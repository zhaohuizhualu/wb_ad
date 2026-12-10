"""估值 / 指数对比 / 透视盈余 API。

外部抓取已下沉到 app/infra/*，本文件只保留聚合逻辑与路由。
（下一次提交会把聚合逻辑移入 services/valuation.py，api 层仅剩路由声明。）
"""
import datetime
import sqlite3
import threading
import time

from fastapi import APIRouter, Query
from loguru import logger

from app.core.config import settings
from app.core.database import SessionLocal
from app.domain.securities import detect_currency, normalize_code, to_secid
from app.infra.fundamentals import fetch_quality_metrics
from app.infra.kline import (
    INDEX_SECIDS,
    INDEX_YEAR_BASE,
    STOCK_YEAR_BASE,
    TENCENT_INDEX_SYMBOLS,
    fetch_index_kline,
    tencent_realtime_quote,
)
from app.infra.market_data import fetch_dividend_yield, fetch_realtime_valuation
from app.models.models import Company, CoreMetric
from app.services.fx import get_exchange_rates, get_fx_rate

router = APIRouter()


def _attach_net_cash_ratio(quality: dict, company_id: int) -> dict:
    """净现比 = 经营现金流净额 / 净利润。净利润从 core_metrics 表读取。"""
    db = SessionLocal()
    try:
        metrics = (
            db.query(CoreMetric)
            .filter(CoreMetric.company_id == company_id, CoreMetric.report_type == "annual")
            .all()
        )
        net_by_year = {m.report_year: m.net_profit for m in metrics}
    finally:
        db.close()
    for year, q in quality.items():
        ocf = q.get("operating_cash")
        net_profit = net_by_year.get(year)
        q["net_cash_ratio"] = round(ocf / net_profit, 2) if (ocf is not None and net_profit) else None
    return quality


@router.get("/valuation")
def get_valuation(code: str = Query(...)):
    """公司详情页：估值快照 + 近十年质量指标。

    返回双货币口径：
      report_currency —— 财务数据的货币（Company.currency）
      quote_currency  —— 实时行情的货币（市场决定）
      market_cap 始终是 quote_currency；market_cap_in_report_currency
      为折算后市值（与净利润同币种，供毛估估/对比直接使用）。
    """
    db = SessionLocal()
    try:
        company = db.query(Company).filter(Company.code == code.upper()).first()
        if not company:
            return {"error": "company not found"}
        company_id = company.id
        report_currency = company.currency or "CNY"
    finally:
        db.close()
    quote_currency = detect_currency(code)

    # 实时估值（市值/价格均为 quote_currency）
    realtime = fetch_realtime_valuation(code)
    # 股息率 = 近12个月每股分红合计 / 最新价（A 股同币种；港美股分红
    # 币种与交易货币通常一致，近似成立；realtime 失败时置空）
    dps = fetch_dividend_yield(code)
    price = realtime.get("price") if realtime else None
    if dps and price:
        realtime["dividend_yield"] = round(dps / price * 100, 2)
    else:
        realtime["dividend_yield"] = None

    # 市值折算到财报货币（净利润同为财报货币，毛估估直接可比）
    market_cap = realtime.get("market_cap")
    if market_cap is not None:
        fx = get_fx_rate(quote_currency, report_currency)
        if fx:
            realtime["market_cap_in_report_currency"] = round(market_cap * fx, 2)

    quality = _attach_net_cash_ratio(fetch_quality_metrics(code), company_id)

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


# 年初基准/指数点位缓存：{key: (timestamp, value...)}
_kline_cache = {}


def _kline_persist_get(key):
    """从 SQLite 读持久化的 K 线基准值（重启后仍可用）。"""
    try:
        conn = sqlite3.connect(str(settings.BASE_DIR / "data" / "db.sqlite3"))
        row = conn.execute("SELECT value FROM kline_cache WHERE key = ?", (key,)).fetchone()
        conn.close()
        return float(row[0]) if row else None
    except Exception:
        return None


def _kline_persist_set(key, value):
    """写入 SQLite（静默失败，缓存库不阻塞主流程）。"""
    try:
        conn = sqlite3.connect(str(settings.BASE_DIR / "data" / "db.sqlite3"))
        conn.execute("CREATE TABLE IF NOT EXISTS kline_cache (key TEXT PRIMARY KEY, value REAL)")
        conn.execute("INSERT OR REPLACE INTO kline_cache (key, value) VALUES (?, ?)", (key, value))
        conn.commit()
        conn.close()
    except Exception as e:
        logger.warning("kline 缓存持久化失败 {}: {}", key, e)


def _stock_year_start_price(code: str):
    """个股今年第一个交易日（或去年末）收盘价，用于 YTD。结果缓存 12h。"""
    full_code = normalize_code(code)
    cache_key = "ysp:%s" % full_code
    cached = _kline_cache.get(cache_key)
    if cached and time.time() - cached[0] < 12 * 3600:
        return cached[1], cached[2]

    year = datetime.date.today().year
    # 取去年12月最后交易日到今年1月底，去年最后一个作为年初基准
    klines = fetch_index_kline(to_secid(full_code), "%d1201" % (year - 1), "%d0131" % year)
    result = (None, None)
    if klines:
        last_year_k = [k for k in klines if k["date"].startswith(str(year - 1))]
        if last_year_k:
            result = (last_year_k[-1]["close"], last_year_k[-1]["date"])
        else:
            result = (klines[0]["close"], klines[0]["date"])
    if result[0] is not None:
        _kline_cache[cache_key] = (time.time(), result[0], result[1])
        _kline_persist_set(cache_key, result[0])
    else:
        persisted = _kline_persist_get(cache_key)
        if persisted is not None:
            result = (persisted, "%d-12-31" % (year - 1))
        else:
            builtin = STOCK_YEAR_BASE.get(full_code, {}).get(year)
            if builtin is not None:
                logger.info("{} 年初基准使用内置表 {}", full_code, builtin)
                result = (builtin, "%d-12-31" % (year - 1))
    return result


def _stock_current_price(code: str):
    return fetch_realtime_valuation(code).get("price")


# YTD 响应级缓存：成功 30min，部分失败 5min（防抖动期反复慢查询）
_ytd_result_cache = {"ts": 0, "ok": False, "data": None}
# YTD 计算互斥锁：防止并发请求各自慢抓一遍（预热线程与请求共用）
_ytd_lock = threading.Lock()


@router.get("/portfolio/ytd-compare")
def portfolio_ytd_compare():
    """我的持仓 vs 三大指数的年度（YTD）收益率对比。

    响应级缓存：完整结果缓存30分钟；不完整结果缓存5分钟。
    并发保护：单一计算锁——预热/计算进行中时，后到请求等锁
    （拿到锁后 double-check 缓存）；等待超时则返回旧缓存。
    """
    this_year = datetime.date.today().year

    def _cache_hit():
        if _ytd_result_cache["data"] is None:
            return None
        ttl = 30 * 60 if _ytd_result_cache["ok"] else 5 * 60
        if time.time() - _ytd_result_cache["ts"] < ttl:
            data = dict(_ytd_result_cache["data"])
            data["cached"] = True
            return data
        return None

    hit = _cache_hit()
    if hit is not None:
        return hit

    acquired = _ytd_lock.acquire(timeout=60)
    try:
        if not acquired:
            if _ytd_result_cache["data"] is not None:
                data = dict(_ytd_result_cache["data"])
                data["cached"] = True
                data["stale"] = True
                return data
            return {"year": this_year, "portfolio_ytd": None, "indexes": {},
                    "details": [], "warming": True}
        hit = _cache_hit()
        if hit is not None:
            return hit
        return _compute_ytd(this_year)
    finally:
        if acquired:
            _ytd_lock.release()


def _compute_ytd(this_year):
    """实际的 YTD 计算（调用方持有 _ytd_lock）。"""
    indexes = {}
    for name, secid in INDEX_SECIDS.items():
        try:
            # 年初基准：内存缓存 -> 内置表 -> 东财K线校准 -> 持久化
            prev_key = "idx_prev:%s" % secid
            cached_prev = _kline_cache.get(prev_key)
            if cached_prev and time.time() - cached_prev[0] < 12 * 3600:
                prev_close = cached_prev[1]
            else:
                prev_close = INDEX_YEAR_BASE.get(secid, {}).get(this_year)
                try:
                    klines_prev = fetch_index_kline(
                        secid, "%d1201" % (this_year - 1), "%d1231" % (this_year - 1)
                    )
                    if klines_prev:
                        prev_close = klines_prev[-1]["close"]
                except Exception:
                    pass
                if prev_close is None:
                    prev_close = _kline_persist_get(prev_key)
                else:
                    _kline_cache[prev_key] = (time.time(), prev_close)
                    _kline_persist_set(prev_key, prev_close)

            # 当前点位：内存缓存 -> 腾讯实时行情 -> 东财K线
            cur_key = "idx_cur:%s" % secid
            cached_cur = _kline_cache.get(cur_key)
            if cached_cur and time.time() - cached_cur[0] < 30 * 60:
                cur = cached_cur[1]
            else:
                cur = None
                tsym = TENCENT_INDEX_SYMBOLS.get(secid)
                if tsym:
                    quote = tencent_realtime_quote(tsym)
                    if quote:
                        cur = quote["price"]
                if cur is None:
                    try:
                        klines_now = fetch_index_kline(
                            secid, "%d0101" % this_year, time.strftime("%Y%m%d")
                        )
                        if klines_now:
                            cur = klines_now[-1]["close"]
                    except Exception:
                        pass
                if cur is None:
                    cur = _kline_persist_get(cur_key)
                else:
                    _kline_cache[cur_key] = (time.time(), cur)
                    _kline_persist_set(cur_key, cur)

            indexes[name] = round((cur / prev_close - 1) * 100, 2) if (prev_close and cur) else None
        except Exception as e:
            logger.warning("指数 {} 获取失败: {}", name, e)
            indexes[name] = None

    # ---- 我的持仓（加权 YTD）----
    conn = sqlite3.connect(str(settings.BASE_DIR / "data" / "db.sqlite3"))
    try:
        rows = conn.execute("SELECT code, name, market, shares, last_price FROM portfolio").fetchall()
    except Exception:
        rows = []
    finally:
        conn.close()

    try:
        rates = get_exchange_rates()
    except Exception:
        rates = {"USD": 7.2, "HKD": 0.92, "CNY": 1.0}

    total_value = 0.0
    weighted_sum = 0.0
    details = []
    for code, name, market, shares, last_price in rows:
        if not shares:
            continue
        # 注意：rates 以币种为键（USD/HKD/CNY），这里用市场名取值恒为 1.0，
        # 即港美股市值未折算。此处保持与历史行为一致，修复需单独决策。
        rate = rates.get(market, 1.0)
        cur_price = last_price if last_price is not None else _stock_current_price(code)
        if cur_price is None:
            continue
        base_price, base_date = _stock_year_start_price(code)
        value = cur_price * shares * rate
        total_value += value

        item = {
            "code": code, "name": name,
            "base_price": base_price, "base_date": base_date,
            "current_price": cur_price,
            "market_value_cny": round(value, 2),
        }
        if base_price:
            yoy = (cur_price / base_price - 1) * 100
            weighted_sum += yoy * value
            item["ytd"] = round(yoy, 2)
        else:
            item["ytd"] = None
        details.append(item)

    result = {
        "year": this_year,
        "portfolio_ytd": round(weighted_sum / total_value, 2) if total_value > 0 else None,
        "indexes": indexes,
        "details": details,
        "generated_at": time.strftime("%Y-%m-%d %H:%M"),
    }

    # 完整结果缓存 30min；只要有指数缺失就按 5min 缓存（下次尽快重试）
    _ytd_result_cache["ts"] = time.time()
    _ytd_result_cache["ok"] = all(v is not None for v in indexes.values())
    _ytd_result_cache["data"] = result
    return result


@router.get("/portfolio/look-through")
def portfolio_look_through():
    """透视盈余：每个持仓归属我的净利润 + EPS 增速 vs 股价表现。"""
    conn = sqlite3.connect(str(settings.BASE_DIR / "data" / "db.sqlite3"))
    try:
        rows = conn.execute("SELECT code, name, market, shares, last_price FROM portfolio").fetchall()
    except Exception:
        rows = []
    finally:
        conn.close()

    sdb = SessionLocal()
    try:
        company_by_code = {c.code: c for c in sdb.query(Company).all()}
        metrics_by_company = {}
        for c in company_by_code.values():
            metrics_by_company[c.code] = (
                sdb.query(CoreMetric)
                .filter(CoreMetric.company_id == c.id, CoreMetric.report_type == "annual")
                .order_by(CoreMetric.report_year.asc())
                .all()
            )
    finally:
        sdb.close()

    result = []
    for code, name, market, shares, last_price in rows:
        company = company_by_code.get(code.upper())
        if not company or not shares:
            continue
        ms = metrics_by_company.get(company.code, [])
        if not ms:
            continue

        latest = ms[-1]

        # 归属净利润 = 净利润 × (我的持股数 / 总股本)；总股本由市值/股价推算
        realtime = fetch_realtime_valuation(company.code)
        market_cap = realtime.get("market_cap")
        price = last_price or realtime.get("price")
        if not market_cap or not price:
            result.append({"code": code, "name": name, "error": "无法获取市值"})
            continue
        total_shares = market_cap / price
        ownership = shares / total_shares if total_shares else None

        base_price, _ = _stock_year_start_price(company.code)
        result.append({
            "code": company.code,
            "name": name,
            "market": market,
            "shares": shares,
            "ownership_pct": round(ownership * 100, 6) if ownership else None,
            "latest_year": latest.report_year,
            "net_profit": latest.net_profit,
            "my_profit": latest.net_profit * ownership if ownership else None,
            "net_profit_yoy": latest.net_profit_yoy,
            "price": price,
            "price_ytd": ((price / base_price - 1) * 100) if base_price and price else None,
            "currency": company.currency or "CNY",
            "pe_ttm": realtime.get("pe_ttm"),
            "years_of_data": len(ms),
        })

    return {"items": result, "generated_at": time.strftime("%Y-%m-%d %H:%M")}
