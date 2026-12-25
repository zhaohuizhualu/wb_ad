"""行情数据适配层（外部系统防腐层）。

外部接口的字段位置、编码、兜底顺序都封闭在这里，上层只看到
`fetch_last_close_price(code) -> (price, date)` 这类稳定契约。
上游接口改版时只需要改这一个模块。

单测不联网：tests/test_valuation_sources.py 用固定报文锁定解析行为。
"""
from datetime import datetime
import re
import time

import requests
from loguru import logger

from app.domain.securities import normalize_code, to_secid, to_tencent_symbol
from app.infra.common import EASTMONEY_HEADERS, TENCENT_HEADERS, num

TENCENT_QUOTE_URL = "https://qt.gtimg.cn/q=%s"
EASTMONEY_STOCK_URL = "%s://push2.eastmoney.com/api/qt/stock/get"
EASTMONEY_SUGGEST_URL = "https://searchapi.eastmoney.com/api/suggest/get"
EASTMONEY_BONUS_URL = "https://datacenter.eastmoney.com/securities/api/data/v1/get"

# 股息率与历史分红缓存：按日更新即可
_dividend_cache = {"data": {}, "timestamp": 0}
_dividend_records_cache = {"data": {}, "ts": {}}
DIVIDEND_CACHE_TTL = 86400

# 东财 push2 熔断器（与 kline.py 同款模式）：云服务器上 push2 间歇性/持续性
# 拒连，每次白等 4 次尝试（https/http × 2 + sleep）才落到腾讯兜底，单次估值
# 请求被拖慢 2s+。连续失败 3 次后熔断 15 分钟，期间直接走腾讯。
_push2_circuit = {"fail": 0, "open_until": 0}
_PUSH2_FAIL_THRESHOLD = 3
_PUSH2_COOLDOWN = 15 * 60

_SUFFIX_BY_QUOTE_ID = (
    ("1.", ".SH"),
    ("0.", ".SZ"),
    ("116.", ".HK"),
    ("105.", ".O"),
    ("106.", ".N"),
    ("107.", ".A"),
)

_SUPPORTED_MARKET_TYPES = ("沪A", "深A", "京A", "港股", "美股")

A_SHARE_SUFFIXES = (".SH", ".SZ", ".BJ")


# ======================================================================
# 个股实时价格
# ======================================================================

def _tencent_symbol(code: str) -> str:
    return to_tencent_symbol(normalize_code(code))


def _parse_quote_date(raw: str) -> str:
    """[30] 字段：A股 20261201145509 / 港美股 "2026/11/30 16:08:19"。"""
    if len(raw) >= 8 and raw[:8].isdigit():
        return "%s-%s-%s" % (raw[:4], raw[4:6], raw[6:8])
    if len(raw) >= 10:
        return raw[:10].replace("/", "-")
    return datetime.now().strftime("%Y-%m-%d")


def _tencent_fields(code: str):
    """取腾讯行情报文字段列表。失败返回 None。"""
    try:
        resp = requests.get(
            TENCENT_QUOTE_URL % _tencent_symbol(code),
            headers=TENCENT_HEADERS,
            timeout=8,
        )
        text = resp.content.decode("gbk", errors="ignore")
        match = re.search(r'="([^"]+)"', text)
        if not match:
            return None
        fields = match.group(1).split("~")
        return fields if len(fields) >= 4 else None
    except Exception as e:
        logger.warning("腾讯行情 {} 获取失败: {}", code, e)
        return None


def tencent_quote(code: str):
    """腾讯行情兜底：返回 (price, date_str) 或 (None, None)。

    响应为 GBK 的 v_symbol="...~..." 格式，[3]=现价，[30]=行情时间。
    """
    fields = _tencent_fields(code)
    if not fields:
        return None, None
    price = num(fields[3])
    if not price or price <= 0:
        return None, None
    return price, _parse_quote_date(fields[30] if len(fields) > 30 else "")


def _record_push2_failure() -> None:
    _push2_circuit["fail"] += 1
    if _push2_circuit["fail"] >= _PUSH2_FAIL_THRESHOLD:
        _push2_circuit["open_until"] = time.time() + _PUSH2_COOLDOWN
        logger.warning("东财 push2 连续失败 {} 次，熔断 {} 分钟，走腾讯兜底",
                       _push2_circuit["fail"], _PUSH2_COOLDOWN // 60)


def fetch_last_close_price(code: str) -> tuple:
    """最新实时价格：东财 push2 主源（共享熔断） -> 腾讯行情兜底。"""
    if time.time() >= _push2_circuit["open_until"]:
        network_failed = False
        for scheme in ("https", "http"):
            try:
                resp = requests.get(
                    EASTMONEY_STOCK_URL % scheme,
                    params={"secid": to_secid(code), "fields": "f43,f60", "fltt": 2},
                    timeout=8,
                    headers=EASTMONEY_HEADERS,
                )
                info = resp.json().get("data")
                if info:
                    # f43 = 最新实时价（盘中/盘前/盘后），f60 = 昨收
                    price = info.get("f43") if info.get("f43") is not None else info.get("f60")
                    if price is not None:
                        _push2_circuit["fail"] = 0
                        return price, datetime.now().strftime("%Y-%m-%d")
            except Exception as e:
                network_failed = True
                logger.warning("东财 {} {} 获取失败: {}", code, scheme, e)
        if network_failed:
            _record_push2_failure()

    price, date_str = tencent_quote(code)
    if price is not None:
        return price, date_str

    logger.warning("获取 {} 股价失败（东财+腾讯均失败）", code)
    return None, None


def validate_stock_code(code: str) -> tuple:
    """校验代码可用性，返回 (是否有效, 错误信息)。会发起一次行情请求。"""
    c = code.upper()
    has_suffix = c.endswith(A_SHARE_SUFFIXES + (".HK", ".O", ".N", ".A"))
    if not has_suffix and not c.isdigit() and not c.isalpha():
        return False, "股票代码格式不正确"

    last_price, _ = fetch_last_close_price(code)
    if last_price is None:
        if not has_suffix:
            return False, "无法获取该股票行情。请检查代码是否正确，或手动添加后缀（如 .SH/.SZ/.HK/.O）"
        return False, "无法获取该股票行情，请检查代码是否正确"

    return True, ""


def search_stocks(query: str, limit: int = 5) -> list:
    """股票联想搜索。失败返回空列表（前端搜索框可降级为无联想）。"""
    try:
        resp = requests.get(
            EASTMONEY_SUGGEST_URL,
            params={"input": query, "type": "14", "count": str(limit)},
            timeout=10,
        )
        items = resp.json().get("QuotationCodeTable", {}).get("Data", [])
        results = []
        for item in items:
            if item.get("SecurityTypeName") not in _SUPPORTED_MARKET_TYPES:
                continue
            quote_id = item.get("QuoteID", "")
            suffix = next((s for prefix, s in _SUFFIX_BY_QUOTE_ID if quote_id.startswith(prefix)), "")
            results.append({
                "code": item.get("Code", "") + suffix,
                "name": item.get("Name", ""),
                "market_type": item.get("SecurityTypeName"),
            })
        return results
    except Exception as e:
        logger.warning("搜索股票失败: {}", e)
        return []


def search_stock_name(code: str) -> tuple:
    """按代码查股票名称，返回 (name, found)。用于添加公司时免手填。"""
    try:
        resp = requests.get(
            EASTMONEY_SUGGEST_URL,
            params={"input": code, "type": "14", "count": "5"},
            timeout=10,
        )
        items = resp.json().get("QuotationCodeTable", {}).get("Data", [])
        for item in items:
            item_code = (item.get("Code") or "").upper()
            if item_code == code.upper() or item_code == code.split(".")[0].upper():
                return item.get("Name", ""), True
        return "", False
    except Exception as e:
        logger.warning("搜索股票名称失败: {}", e)
        return "", False


# ======================================================================
# 估值快照（市值 / PE / PB）
# ======================================================================

def fetch_realtime_valuation_tencent(code: str) -> dict:
    """腾讯行情兜底源（qt.gtimg.cn，稳定、GBK 编码）。

    字段位置（实测校准，2026-11-30）：
      A股: [3]价 [39]PE(TTM) [44]/[45]总市值(亿CNY) [46]PB [52]PE静 [53]PE(TTM)
      港股: [3]价 [39]PE(TTM) [44]/[45]总市值(亿HKD)
      美股: [3]价 [39]PE(TTM) [45]总市值(亿USD) [47]股息率% [51]PB
    市值统一乘 1e8 回原币种。
    """
    symbol = _tencent_symbol(code)
    fields = _tencent_fields(code)
    if not fields or len(fields) < 46:
        return {}

    price = num(fields[3])
    if price is None or price <= 0:
        return {}

    def at(idx):
        return num(fields[idx]) if len(fields) > idx else None

    if symbol.startswith(("sh", "sz")):
        market_cap = at(44) or at(45)
        return {
            "price": price, "name": fields[1],
            "market_cap": market_cap * 1e8 if market_cap else None,
            "pe_ttm": at(53) or at(39),
            "pe_static": at(52),
            "pe_dynamic": None,
            "pb": at(46),
        }
    if symbol.startswith("hk"):
        market_cap = at(44) or at(45)
        return {
            "price": price, "name": fields[1],
            "market_cap": market_cap * 1e8 if market_cap else None,
            "pe_ttm": at(39),
            "pe_static": None,
            "pe_dynamic": None,
            "pb": None,
        }
    market_cap = at(45)
    return {
        "price": price, "name": fields[1],
        "market_cap": market_cap * 1e8 if market_cap else None,
        "pe_ttm": at(39),
        "pe_static": None,
        "pe_dynamic": None,
        "pb": at(51),
    }


def fetch_realtime_valuation(code: str) -> dict:
    """实时估值：市值、PE(TTM)、PE(静)、PB。

    主源：东财 qt/stock/get（字段全：PE静/PE动/PB），带熔断：
    连续失败达到阈值后冷却期内跳过东财直接走腾讯（push2 拒连时
    白等 4 次重试会把单次请求拖慢 2s+，见 _push2_circuit）。
    兜底：腾讯 qt.gtimg.cn（东财 push2 对云服务器间歇性拒连时的备用路径）
    字段映射（东财）：f43价/f116市值/f162 PE静/f163 PE(TTM)/f164 PE动/f167 PB
    """
    if time.time() >= _push2_circuit["open_until"]:
        params = {
            "secid": to_secid(code),
            "fields": "f43,f57,f58,f116,f162,f163,f164,f167",
            "fltt": 2,
        }
        network_failed = False
        for scheme in ("https", "http"):
            for attempt in range(2):
                try:
                    resp = requests.get(
                        EASTMONEY_STOCK_URL % scheme,
                        params=params,
                        headers=EASTMONEY_HEADERS,
                        timeout=8,
                    )
                    data = resp.json().get("data")
                    if data and data.get("f43") is not None:
                        _push2_circuit["fail"] = 0
                        return {
                            "price": data.get("f43"),
                            "name": data.get("f58"),
                            "market_cap": data.get("f116"),
                            "pe_ttm": data.get("f163") or None,
                            "pe_static": data.get("f162") or None,   # 美股此字段常为 0，归一为 None
                            "pe_dynamic": data.get("f164") or None,
                            "pb": data.get("f167") or None,
                        }
                except Exception as e:
                    # 只有网络异常（拒连/超时）才计入熔断；正常响应但字段
                    # 缺失是数据问题，不该让 push2 被熔断。
                    network_failed = True
                    logger.warning("获取 {} 实时估值 {} 第{}次: {}", code, scheme, attempt + 1, e)
                time.sleep(0.5)

        if network_failed:
            _record_push2_failure()
    else:
        logger.info("东财 push2 熔断中，{} 直接走腾讯", code)

    result = fetch_realtime_valuation_tencent(code)
    if result:
        return result
    return {}


# ======================================================================
# 股息率
# ======================================================================

def fetch_dividend_records(code: str) -> list:
    """A 股历史分红原始记录（除息日倒序），带 24h 缓存，港美股返回空列表。

    供历年股息率与近 12 个月股息率共用同一份抓取，避免两处请求口径漂移。
    字段口径：REPORT_DATE=报告年度，PRETAX_BONUS_RMB=每 10 股税前派息。
    """
    c = code.upper()
    if not c.endswith(A_SHARE_SUFFIXES):
        return []
    now = time.time()
    ts = _dividend_records_cache["ts"].get(c)
    if ts is not None and now - ts < DIVIDEND_CACHE_TTL:
        return _dividend_records_cache["data"][c]
    try:
        resp = requests.get(
            EASTMONEY_BONUS_URL,
            params={
                "reportName": "RPT_SHAREBONUS_DET",
                "columns": "ALL",
                "filter": '(SECURITY_CODE="%s")' % c.split(".")[0],
                "pageNumber": 1,
                "pageSize": 50,
                "sortColumns": "EX_DIVIDEND_DATE",
                "sortTypes": "-1",
            },
            headers=EASTMONEY_HEADERS,
            timeout=10,
        )
        rows = (resp.json().get("result") or {}).get("data") or []
        if rows:
            _dividend_records_cache["data"][c] = rows
            _dividend_records_cache["ts"][c] = now
        return rows
    except Exception as e:
        logger.warning("获取 {} 历史分红记录失败: {}", code, e)
        return []


def fetch_dividend_yield(code: str):
    """近 12 个月每股分红合计 → 股息率(%)。

    A 股用 RPT_SHAREBONUS_DET（PRETAX_BONUS_RMB 是每 10 股税前派息，需 /10）。
    复用 fetch_dividend_records() 缓存，并排除未落地的预案/预披露。
    港美股接口口径不同，暂不支持，返回 None。
    """
    c = code.upper()
    if not c.endswith(A_SHARE_SUFFIXES):
        return None

    now = time.time()
    if now - _dividend_cache["timestamp"] > DIVIDEND_CACHE_TTL:
        _dividend_cache["data"] = {}
        _dividend_cache["timestamp"] = now
    if c in _dividend_cache["data"]:
        return _dividend_cache["data"][c]

    rows = fetch_dividend_records(c)
    if not rows:
        return None

    cutoff = time.time() - 365 * 86400
    total = 0.0
    for row in rows:
        progress = str(row.get("ASSIGN_PROGRESS") or "")
        if progress and progress != "实施分配":
            continue
        ex_date = row.get("EX_DIVIDEND_DATE") or ""
        if not ex_date:
            continue
        try:
            paid_at = datetime.strptime(ex_date[:10], "%Y-%m-%d").timestamp()
        except ValueError:
            continue
        if paid_at >= cutoff:
            bonus = num(row.get("PRETAX_BONUS_RMB"))   # 每 10 股
            if bonus:
                total += bonus / 10.0

    yield_pct = total if total else None
    _dividend_cache["data"][c] = yield_pct
    return yield_pct
