"""行情数据适配层（外部系统防腐层）。

外部接口的字段位置、编码、兜底顺序都封闭在这里，上层只看到
`fetch_last_close_price(code) -> (price, date)` 这类稳定契约。
上游接口改版时只需要改这一个模块。

这些函数会发起网络请求，因此不写单元测试断言数值，而是由
tests/test_valuation_sources.py 用固定报文锁定解析行为。
"""
from datetime import datetime
import re

import requests
from loguru import logger

from app.domain.securities import to_secid

_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
       "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")

TENCENT_QUOTE_URL = "https://qt.gtimg.cn/q=%s"
EASTMONEY_STOCK_URL = "%s://push2.eastmoney.com/api/qt/stock/get"
EASTMONEY_SUGGEST_URL = "https://searchapi.eastmoney.com/api/suggest/get"

_SUFFIX_BY_QUOTE_ID = (
    ("1.", ".SH"),
    ("0.", ".SZ"),
    ("116.", ".HK"),
    ("105.", ".O"),
    ("106.", ".N"),
    ("107.", ".A"),
)

_SUPPORTED_MARKET_TYPES = ("沪A", "深A", "京A", "港股", "美股")


def _tencent_symbol(code: str) -> str:
    c = code.upper()
    if c.endswith(".SH"):
        return "sh" + c.replace(".SH", "")
    if c.endswith((".SZ", ".BJ")):
        return "sz" + c.replace(".SZ", "").replace(".BJ", "")
    if c.endswith(".HK"):
        return "hk" + c.replace(".HK", "")
    for suffix in (".O", ".N", ".A"):
        if c.endswith(suffix):
            return "us" + c.replace(suffix, "")
    return "us" + c


def tencent_quote(code: str):
    """腾讯行情兜底：返回 (price, date_str) 或 (None, None)。

    响应为 GBK 的 v_symbol="...~..." 格式，[3]=现价，[30]=行情时间。
    """
    try:
        resp = requests.get(
            TENCENT_QUOTE_URL % _tencent_symbol(code),
            headers={"User-Agent": _UA, "Referer": "https://gu.qq.com/"},
            timeout=8,
        )
        text = resp.content.decode("gbk", errors="ignore")
        m = re.search(r'="([^"]+)"', text)
        if not m:
            return None, None
        fields = m.group(1).split("~")
        if len(fields) < 4:
            return None, None
        try:
            price = float(fields[3])
        except (TypeError, ValueError):
            return None, None
        if price <= 0:
            return None, None
        return price, _parse_quote_date(fields[30] if len(fields) > 30 else "")
    except Exception as e:
        logger.warning("腾讯行情 {} 获取失败: {}", code, e)
        return None, None


def _parse_quote_date(raw: str) -> str:
    """[30] 字段：A股 20261201145509 / 港美股 "2026/11/30 16:08:19"。"""
    if len(raw) >= 8 and raw[:8].isdigit():
        return "%s-%s-%s" % (raw[:4], raw[4:6], raw[6:8])
    if len(raw) >= 10:
        return raw[:10].replace("/", "-")
    return datetime.now().strftime("%Y-%m-%d")


def fetch_last_close_price(code: str) -> tuple:
    """最新实时价格：东财 push2 主源 -> 腾讯行情兜底。"""
    for scheme in ("https", "http"):
        try:
            resp = requests.get(
                EASTMONEY_STOCK_URL % scheme,
                params={"secid": to_secid(code), "fields": "f43,f60", "fltt": 2},
                timeout=8,
                headers={"User-Agent": _UA, "Referer": "https://quote.eastmoney.com/"},
            )
            info = resp.json().get("data")
            if info:
                # f43 = 最新实时价（盘中/盘前/盘后），f60 = 昨收
                price = info.get("f43") if info.get("f43") is not None else info.get("f60")
                if price is not None:
                    return price, datetime.now().strftime("%Y-%m-%d")
        except Exception as e:
            logger.warning("东财 {} {} 获取失败: {}", code, scheme, e)

    price, date_str = tencent_quote(code)
    if price is not None:
        return price, date_str

    logger.warning("获取 {} 股价失败（东财+腾讯均失败）", code)
    return None, None


def validate_stock_code(code: str) -> tuple:
    """校验代码可用性，返回 (是否有效, 错误信息)。会发起一次行情请求。"""
    c = code.upper()
    valid_suffixes = (".SH", ".SZ", ".BJ", ".HK", ".O", ".N", ".A")
    has_suffix = c.endswith(valid_suffixes)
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
