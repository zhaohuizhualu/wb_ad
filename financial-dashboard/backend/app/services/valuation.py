"""估值 / 指数对比 / 透视盈余用例编排。

这里集中了三块逻辑：单公司估值快照、持仓 YTD 对比、透视盈余。
共同点是「外部行情 + 本地持仓/财报」的聚合，因此放在 service 层，
api 层只做参数与路由。

YTD 计算带进程内缓存与互斥锁：一次计算要抓多个行情源，耗时可达数十秒，
并发请求必须共享同一次计算（否则会把上游打到限流）。
"""
from concurrent.futures import ThreadPoolExecutor
import datetime
import threading
import time

from loguru import logger

from app.domain.securities import detect_currency, market_to_currency, normalize_code, to_secid
from app.domain.valuation import (
    dividend_yield_pct,
    market_cap_in_currency,
    net_cash_ratio,
    ownership_ratio,
    pct_change,
)
from app.infra import fundamentals, market_data
from app.infra.kline import (
    INDEX_SECIDS,
    INDEX_YEAR_BASE,
    STOCK_YEAR_BASE,
    TENCENT_INDEX_SYMBOLS,
    fetch_index_kline,
    tencent_realtime_quote,
)
from app.repositories.company import CompanyRepository
from app.repositories.kline_cache import KlineCacheRepository
from app.repositories.metrics import MetricsRepository
from app.repositories.portfolio import PortfolioRepository
from app.services.fx import get_exchange_rates, get_fx_rate

# 年初基准/指数点位内存缓存：{key: (timestamp, value, ...)}
_KLINE_CACHE = {}
_KLINE_TTL = 12 * 3600
_INDEX_CURRENT_TTL = 30 * 60

# YTD 响应级缓存：完整结果 30min，部分失败 5min（防抖动期反复慢查询）
_YTD_CACHE = {"ts": 0, "ok": False, "data": None}
_LT_CACHE = {"ts": 0, "data": None}
_LT_TTL = 5 * 60
# YTD 计算互斥锁：预热线程与请求共用
_YTD_LOCK = threading.Lock()


class ValuationService:
    def __init__(self, db):
        self.db = db
        self.companies = CompanyRepository(db)
        self.metrics = MetricsRepository(db)
        self.portfolio = PortfolioRepository(db)
        self.kline_cache = KlineCacheRepository(db)

    # ------------------------------------------------------------------
    # 单公司估值快照
    # ------------------------------------------------------------------

    def snapshot(self, code: str) -> dict:
        """估值快照 + 近十年质量指标（双货币口径）。

        report_currency —— 财务数据的货币（Company.currency）
        quote_currency  —— 实时行情的货币（市场决定）
        market_cap 始终是 quote_currency；market_cap_in_report_currency
        为折算后市值（与净利润同币种，供毛估估直接使用）。
        """
        company = self.companies.get_by_code(code)
        if company is None:
            return {"error": "company not found"}

        quote_currency = detect_currency(code)
        report_currency = company.currency or "CNY"

        realtime = market_data.fetch_realtime_valuation(code)
        realtime["dividend_yield"] = dividend_yield_pct(
            market_data.fetch_dividend_yield(code), realtime.get("price")
        )

        converted = market_cap_in_currency(
            realtime.get("market_cap"), get_fx_rate(quote_currency, report_currency)
        )
        if converted is not None:
            realtime["market_cap_in_report_currency"] = converted

        quality = self._with_net_cash_ratio(
            fundamentals.fetch_quality_metrics(code), company.id
        )

        return {
            "code": code.upper(),
            "currency": report_currency,          # 向后兼容字段（= report_currency）
            "report_currency": report_currency,
            "quote_currency": quote_currency,
            "realtime": realtime,
            "quality": [
                {
                    "year": year,
                    "roe": q.get("roe"),
                    "roic": q.get("roic"),
                    "debt_asset_ratio": q.get("debt_asset_ratio"),
                    "net_cash_ratio": q.get("net_cash_ratio"),
                    "cash": q.get("cash"),
                    "interest_debt": q.get("interest_debt"),
                    "operating_cash": q.get("operating_cash"),
                    "eps": q.get("eps"),
                    "bps": q.get("bps"),
                }
                for year, q in sorted(quality.items(), reverse=True)
            ],
        }

    def _with_net_cash_ratio(self, quality: dict, company_id: int) -> dict:
        net_profit_by_year = {
            m.report_year: m.net_profit for m in self.metrics.annual_for_company(company_id)
        }
        for year, row in quality.items():
            row["net_cash_ratio"] = net_cash_ratio(
                row.get("operating_cash"), net_profit_by_year.get(year)
            )
        return quality

    # ------------------------------------------------------------------
    # 持仓 vs 指数 YTD 对比
    # ------------------------------------------------------------------

    def ytd_compare(self) -> dict:
        this_year = datetime.date.today().year

        hit = self._ytd_cache_hit()
        if hit is not None:
            return hit

        acquired = _YTD_LOCK.acquire(timeout=60)
        try:
            if not acquired:
                if _YTD_CACHE["data"] is not None:
                    stale = dict(_YTD_CACHE["data"])
                    stale.update(cached=True, stale=True)
                    return stale
                return {
                    "year": this_year, "portfolio_ytd": None,
                    "indexes": {}, "details": [], "warming": True,
                }
            hit = self._ytd_cache_hit()
            if hit is not None:
                return hit
            return self._compute_ytd(this_year)
        finally:
            if acquired:
                _YTD_LOCK.release()

    @staticmethod
    def _ytd_cache_hit():
        if _YTD_CACHE["data"] is None:
            return None
        ttl = 30 * 60 if _YTD_CACHE["ok"] else 5 * 60
        if time.time() - _YTD_CACHE["ts"] < ttl:
            data = dict(_YTD_CACHE["data"])
            data["cached"] = True
            return data
        return None

    def _compute_ytd(self, this_year: int) -> dict:
        """实际计算（调用方持有 _YTD_LOCK）。"""
        indexes = {name: self._index_ytd(name, secid, this_year)
                   for name, secid in INDEX_SECIDS.items()}

        weighted_value = 0.0
        weighted_sum = 0.0
        details = []
        try:
            rates = get_exchange_rates()
        except Exception:
            rates = {"USD": 7.2, "HKD": 0.92, "CNY": 1.0}

        for position in self.portfolio.list_chronological():
            if not position.shares:
                continue
            # rates 以币种为键，持仓存的是市场名，必须先做映射（见 ADR 0004 缺陷 1）。
            rate = rates.get(market_to_currency(position.market), 1.0)

            cur_price = position.last_price
            if cur_price is None:
                cur_price = market_data.fetch_realtime_valuation(position.code).get("price")
            if cur_price is None:
                continue

            base_price, base_date = self._year_start_price(position.code)
            value = cur_price * position.shares * rate

            ytd = pct_change(cur_price, base_price)
            if ytd is not None:
                weighted_value += value
                weighted_sum += ytd * value
            details.append({
                "code": position.code,
                "name": position.name,
                "base_price": base_price,
                "base_date": base_date,
                "current_price": cur_price,
                "ytd": round(ytd, 2) if ytd is not None else None,
                "market_value_cny": round(value, 2),
            })

        result = {
            "year": this_year,
            "portfolio_ytd": round(weighted_sum / weighted_value, 2) if weighted_value > 0 else None,
            "indexes": indexes,
            "details": details,
            "generated_at": time.strftime("%Y-%m-%d %H:%M"),
        }

        _YTD_CACHE["ts"] = time.time()
        _YTD_CACHE["ok"] = all(v is not None for v in indexes.values())
        _YTD_CACHE["data"] = result
        return result

    def _index_ytd(self, name: str, secid: str, this_year: int):
        try:
            prev_close = self._index_base(secid, this_year)
            current = self._index_current(secid, this_year)
            if prev_close and current:
                return round((current / prev_close - 1) * 100, 2)
            return None
        except Exception as e:
            logger.warning("指数 {} 获取失败: {}", name, e)
            return None

    def _index_base(self, secid: str, this_year: int):
        """年初基准：内存缓存 -> 内置表 -> 东财K线校准 -> 持久化。"""
        key = "idx_prev:%s" % secid
        cached = _KLINE_CACHE.get(key)
        if cached and time.time() - cached[0] < _KLINE_TTL:
            return cached[1]

        prev_close = INDEX_YEAR_BASE.get(secid, {}).get(this_year)
        try:
            klines = fetch_index_kline(
                secid, "%d1201" % (this_year - 1), "%d1231" % (this_year - 1)
            )
            # 只有覆盖到上年最后一个交易日的 K 线才算「年末收盘」。
            # 请求区间到 12-31 但上游偶发只返回到 12 月中旬，此时最后一条
            # 只是盘中某天的收盘，覆盖内置基准会把年初基准错记成半个多月前
            # 的点位，YTD 偏差被放大（见 ADR 0004 缺陷 2）。
            if klines:
                last_date = klines[-1].get("date") or ""
                covers_year_end = False
                if len(last_date) >= 10 and last_date.startswith("%d-12-" % (this_year - 1)):
                    # 月末最后几个交易日；12-25 是保守下界，覆盖各市场的休市安排
                    covers_year_end = int(last_date[8:10]) >= 25
                if covers_year_end:
                    prev_close = klines[-1]["close"]
        except Exception:
            pass

        if prev_close is None:
            return self.kline_cache.get(key)
        _KLINE_CACHE[key] = (time.time(), prev_close)
        self._persist(key, prev_close)
        return prev_close

    def _index_current(self, secid: str, this_year: int):
        """当前点位：内存缓存 -> 腾讯实时行情 -> 东财K线 -> 持久化。"""
        key = "idx_cur:%s" % secid
        cached = _KLINE_CACHE.get(key)
        if cached and time.time() - cached[0] < _INDEX_CURRENT_TTL:
            return cached[1]

        current = None
        symbol = TENCENT_INDEX_SYMBOLS.get(secid)
        if symbol:
            quote = tencent_realtime_quote(symbol)
            if quote:
                current = quote["price"]
        if current is None:
            try:
                klines = fetch_index_kline(secid, "%d0101" % this_year, time.strftime("%Y%m%d"))
                if klines:
                    current = klines[-1]["close"]
            except Exception:
                pass

        if current is None:
            return self.kline_cache.get(key)
        _KLINE_CACHE[key] = (time.time(), current)
        self._persist(key, current)
        return current

    def _year_start_price(self, code: str):
        """个股年初基准价（今年第一个交易日或上年末收盘），缓存 12h。"""
        full_code = normalize_code(code)
        key = "ysp:%s" % full_code
        cached = _KLINE_CACHE.get(key)
        if cached and time.time() - cached[0] < _KLINE_TTL:
            return cached[1], cached[2]

        year = datetime.date.today().year
        klines = fetch_index_kline(to_secid(full_code), "%d1201" % (year - 1), "%d0131" % year)
        result = (None, None)
        if klines:
            last_year = [k for k in klines if k["date"].startswith(str(year - 1))]
            picked = last_year[-1] if last_year else klines[0]
            result = (picked["close"], picked["date"])

        if result[0] is not None:
            _KLINE_CACHE[key] = (time.time(), result[0], result[1])
            self._persist(key, result[0])
            return result

        persisted = self.kline_cache.get(key)
        if persisted is not None:
            return persisted, "%d-12-31" % (year - 1)

        builtin = STOCK_YEAR_BASE.get(full_code, {}).get(year)
        if builtin is not None:
            logger.info("{} 年初基准使用内置表 {}", full_code, builtin)
            return builtin, "%d-12-31" % (year - 1)
        return (None, None)

    def _persist(self, key: str, value) -> None:
        """缓存写库失败不影响主流程。"""
        try:
            self.kline_cache.set(key, value)
        except Exception as e:
            logger.warning("kline 缓存持久化失败 {}: {}", key, e)

    # ------------------------------------------------------------------
    # 透视盈余
    # ------------------------------------------------------------------

    def look_through(self) -> dict:
        """每个持仓归属我的净利润 + EPS 增速 vs 股价表现（带缓存与并发抓取）。"""
        if _LT_CACHE["data"] is not None and time.time() - _LT_CACHE["ts"] < _LT_TTL:
            return dict(_LT_CACHE["data"])

        companies = {normalize_code(c.code): c for c in self.companies.all()}
        metrics_by_company = {}
        for metric in self.metrics.annual_all():
            metrics_by_company.setdefault(metric.company_id, []).append(metric)

        targets = []
        for position in self.portfolio.list_chronological():
            company = companies.get(normalize_code(position.code))
            series = metrics_by_company.get(company.id, []) if company else []
            if company is None or not position.shares or not series:
                continue
            targets.append((position, company, series))

        # 仅并发执行外部行情请求；SQLAlchemy 会话留在主线程
        def _fetch_one(code: str):
            return market_data.fetch_realtime_valuation(code), self._year_start_price(code)[0]

        with ThreadPoolExecutor(max_workers=6) as pool:
            fetched = list(pool.map(lambda t: _fetch_one(t[1].code), targets))

        items = []
        for (position, company, series), (realtime, base_price) in zip(targets, fetched):
            latest = series[-1]
            market_cap = realtime.get("market_cap")
            # 优先与 market_cap 同源的实时价，避免旧 last_price 扭曲总股本推算
            price = realtime.get("price") or position.last_price
            if not market_cap or not price:
                items.append({"code": position.code, "name": position.name,
                              "error": "无法获取市值"})
                continue

            ownership = ownership_ratio(position.shares, market_cap, price)
            items.append({
                "code": company.code,
                "name": position.name,
                "market": position.market,
                "shares": position.shares,
                "ownership_pct": round(ownership * 100, 6) if ownership else None,
                "latest_year": latest.report_year,
                "net_profit": latest.net_profit,
                "my_profit": latest.net_profit * ownership if ownership else None,
                "net_profit_yoy": latest.net_profit_yoy,
                "price": price,
                "price_ytd": pct_change(price, base_price),
                "currency": company.currency or "CNY",
                "pe_ttm": realtime.get("pe_ttm"),
                "years_of_data": len(series),
            })

        result = {"items": items, "generated_at": time.strftime("%Y-%m-%d %H:%M")}
        if items and not any("error" in item for item in items):
            _LT_CACHE.update({"ts": time.time(), "data": result})
        return result
