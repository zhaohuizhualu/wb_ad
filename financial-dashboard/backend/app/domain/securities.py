"""领域层：证券代码规则。

将原先散落在 api/portfolio.py、api/companies.py、api/valuation.py 中重复且
互相引用的纯函数收敛到此处。领域层不依赖 FastAPI / SQLAlchemy / 网络，
可被任意上层（api / services / tasks）单向依赖。
"""
from __future__ import annotations

_VALID_SUFFIXES = (".SH", ".SZ", ".BJ", ".HK", ".O", ".N", ".A")


def normalize_code(code: str) -> str:
    """补全股票代码后缀。无后缀时按前缀推断市场，已带后缀则原样返回（大写）。"""
    c = code.strip().upper()
    if any(c.endswith(s) for s in _VALID_SUFFIXES):
        return c

    if c.isdigit():
        if c.startswith(("600", "601", "603", "605", "688")):
            return c + ".SH"
        if c.startswith(("000", "001", "002", "003", "300", "301")):
            return c + ".SZ"
        if c.startswith(("430", "83", "87", "88", "92")):
            return c + ".BJ"
        if c.startswith("0") or c.startswith("8") or (1 <= len(c) <= 5):
            return c + ".HK"
        return c + ".SZ"

    if c.isalpha():
        return c + ".O"

    return c


def detect_market(code: str) -> str:
    """按代码后缀判定市场名称。"""
    c = code.upper()
    if c.endswith(".HK"):
        return "港股"
    if c.endswith((".O", ".N", ".A")):
        return "美股"
    if c.endswith((".SH", ".SZ", ".BJ")):
        return "A股"
    return "A股"


def detect_currency(code: str) -> str:
    """按代码后缀判定交易币种。"""
    c = code.upper()
    if c.endswith(".HK"):
        return "HKD"
    if c.endswith((".O", ".N", ".A")):
        return "USD"
    return "CNY"


_MARKET_CURRENCY = {"A股": "CNY", "港股": "HKD", "美股": "USD"}


def market_to_currency(market: str) -> str:
    """市场名 → 币种键。

    汇率表以币种（USD/HKD/CNY）为键，而持仓表存的是市场名（美股/港股/A股）。
    历史上曾直接 `rates.get(market, 1.0)`，键对不上导致港美股市值恒按 1.0 折算。
    这里提供唯一映射，供所有需要「市场 → 汇率」的地方共用。
    未知市场回落 CNY，与 detect_currency 的默认行为一致。
    """
    return _MARKET_CURRENCY.get(market, "CNY")


def to_secid(code: str) -> str:
    """东财 secid：1.600519 / 0.000001 / 116.09992 / 105.AAPL。"""
    c = code.upper()
    if c.endswith(".SH"):
        return "1." + c.replace(".SH", "")
    if c.endswith(".SZ"):
        return "0." + c.replace(".SZ", "")
    if c.endswith(".BJ"):
        return "0." + c.replace(".BJ", "")
    if c.endswith(".HK"):
        return "116." + c.replace(".HK", "")
    if c.endswith(".O"):
        return "105." + c.replace(".O", "")
    if c.endswith(".N"):
        return "106." + c.replace(".N", "")
    if c.endswith(".A"):
        return "107." + c.replace(".A", "")
    return "0." + c


def to_tencent_symbol(code: str) -> str:
    """腾讯行情代码：sh600519 / sz300750 / hk09992 / usAAPL。"""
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
