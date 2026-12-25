"""指数 / 个股 K 线适配层。

上游稳定性差：东财 push2his 会间歇性拒连，腾讯 ifzq 有 WAF 风控。
因此这里内置了熔断器与兜底顺序，并保留「年初基准内置表」——
一年只有一个数，硬编码比反复抓取可靠。上层拿到的永远是
`[{date, close}]`，不感知数据来自哪个源。
"""
import re
import time

import requests
from loguru import logger

from app.infra.common import EASTMONEY_HEADERS, num

INDEX_SECIDS = {
    "沪深300": "1.000300",
    "标普500": "100.SPX",
    "纳斯达克100": "100.NDX",
}

# 指数不能用个股规则转换，单独映射
TENCENT_INDEX_SYMBOLS = {
    "1.000300": "sh000300",
    "100.SPX": "usINX",
    "100.NDX": "usNDX",
}

# 年初基准内置表：{secid: {年份: 上年末收盘}}
INDEX_YEAR_BASE = {
    "1.000300": {2026: 4629.94},
    "100.SPX": {2026: 6845.50},
    "100.NDX": {2026: 23241.99},
}

# 个股年初基准内置表：{完整代码: {年份: 上年末收盘}}
STOCK_YEAR_BASE = {
    "600519.SH": {2026: 1349.16},
    "300750.SZ": {2026: 358.95},
    "300207.SZ": {2026: 26.06},
    "09992.HK": {2026: 184.975},
    "02228.HK": {2026: 9.46},
    "TSLA.O": {2026: 449.72},
    "PDD.O": {2026: 113.39},
    "GOOGL.O": {2026: 312.35},
    "AAPL.O": {2026: 355.58},
}

# 历史已完成年份的不复权年末收盘价不可变，进程内长期缓存
_YEAR_END_CACHE = {}

# 东财 push2his 熔断器：拒连期每个标的白等 8s 太贵，连续失败 3 次后
# 15 分钟内直接跳过东财走兜底源
_em_circuit = {"fail": 0, "open_until": 0}


def _secid_to_tencent(secid: str):
    """东财 secid -> 腾讯代码。指数走映射表，个股按市场前缀转换。"""
    if secid in TENCENT_INDEX_SYMBOLS:
        return TENCENT_INDEX_SYMBOLS[secid]
    market, code = secid.split(".", 1) if "." in secid else ("", secid)
    if market == "1":
        return "sh" + code
    if market == "0":
        return "sz" + code
    if market == "116":
        return "hk" + code
    if market in ("105", "106", "107"):
        return "us" + code
    return None


def tencent_realtime_quote(symbol: str):
    """腾讯实时行情（稳定源）。返回 {price, name} 或 None。"""
    try:
        resp = requests.get(
            "https://qt.gtimg.cn/q=%s" % symbol,
            headers={"User-Agent": EASTMONEY_HEADERS["User-Agent"],
                     "Referer": "https://gu.qq.com/"},
            timeout=8,
        )
        text = resp.content.decode("gbk", errors="ignore")
        found = re.search(r'="([^"]+)"', text)
        if not found:
            return None
        fields = found.group(1).split("~")
        if len(fields) < 4:
            return None
        price = num(fields[3])
        if not price or price <= 0:
            return None
        return {"price": price, "name": fields[1]}
    except Exception as e:
        logger.warning("腾讯实时行情 {} 失败: {}", symbol, e)
        return None


def _tencent_kline(secid: str, beg: str, end: str, adjust: str = "qfq") -> list:
    """腾讯 ifzq 历史 K 线（3 次重试）。该域名有 WAF 风控，密集调用会被封。

    adjust: "qfq" 前复权（YTD 等收益率场景）；"raw" 不复权（真实成交价，
    股息率分母必须用不复权价——前复权以当前价倒推历史，大额分红会把
    早年价格推成负数/失真）。腾讯接口复权参数留空即不复权。
    """
    symbol = _secid_to_tencent(secid)
    if not symbol:
        return []
    # 腾讯接口复权位留空即不复权，传 "raw" 无效；不复权时禁止回退 qfqday
    fq = "" if adjust == "raw" else adjust
    for attempt in range(3):
        try:
            beg_fmt = "%s-%s-%s" % (beg[:4], beg[4:6], beg[6:8])
            end_fmt = "%s-%s-%s" % (end[:4], end[4:6], end[6:8])
            resp = requests.get(
                "https://web.ifzq.gtimg.cn/appstock/app/fqkline/get",
                params={"param": "%s,day,%s,%s,320,%s" % (symbol, beg_fmt, end_fmt, fq)},
                headers=EASTMONEY_HEADERS,
                timeout=10,
            )
            # 结构: data -> {symbol} -> {day|qfqday: [[date, open, close, high, low, vol], ...]}
            sym_data = (resp.json().get("data") or {}).get(symbol) or {}
            rows = sym_data.get("day") or ([] if adjust == "raw" else sym_data.get("qfqday") or [])
            result = [{"date": r[0], "close": float(r[2])} for r in rows if len(r) >= 3]
            if result:
                logger.info("K线使用腾讯兜底源 {} ({}条, 第{}次尝试)", secid, len(result), attempt + 1)
                return result
        except Exception as e:
            logger.warning("腾讯K线 {} 第{}次失败: {}", secid, attempt + 1, e)
        time.sleep(0.5)
    return []


def fetch_index_kline(secid: str, beg: str, end: str, adjust: str = "qfq") -> list:
    """取日 K 收盘价。主源东财 push2his（带熔断），失败降级腾讯 ifzq。

    adjust 含义同 _tencent_kline："qfq" 前复权，"raw" 不复权。
    东财 fqt: 1=前复权, 0=不复权。
    """
    if time.time() < _em_circuit["open_until"]:
        logger.info("东财K线熔断中，{} 直接走腾讯", secid)
        return _tencent_kline(secid, beg, end, adjust)

    params = {
        "secid": secid,
        "fields1": "f1,f2,f3",
        "fields2": "f51,f53",   # date, close
        "klt": 101,             # 日线
        "fqt": 0 if adjust == "raw" else 1,
        "beg": beg,
        "end": end,
    }
    # 单次尝试：拒连时 8s 超时即走兜底，不反复重试拖慢整体
    try:
        resp = requests.get(
            "https://push2his.eastmoney.com/api/qt/stock/kline/get",
            params=params,
            headers=EASTMONEY_HEADERS,
            timeout=8,
        )
        klines = (resp.json().get("data") or {}).get("klines") or []
        if klines:
            _em_circuit["fail"] = 0
            return [{"date": k.split(",")[0], "close": float(k.split(",")[1])} for k in klines]
        return []
    except Exception as e:
        _em_circuit["fail"] += 1
        if _em_circuit["fail"] >= 3:
            _em_circuit["open_until"] = time.time() + 15 * 60
            logger.warning("东财K线连续失败 {} 次，熔断 15 分钟", _em_circuit["fail"])
        logger.warning("东财K线 {} 失败，转腾讯: {}", secid, e)
        return _tencent_kline(secid, beg, end, adjust)


def get_year_end_close(secid: str, year: int, adjust: str = "raw"):
    """某年最后一个交易日收盘价。

    默认不复权（真实成交价）。股息率分母等历史价格场景必须不复权：
    前复权以当前价倒推历史，茅台多年大额分红后 2015 年被算成 -79 元。
    """
    klines = fetch_index_kline(secid, "%d0101" % year, "%d1231" % year, adjust)
    if klines:
        return klines[-1]["close"], klines[-1]["date"]
    return None, None


def get_year_end_closes(secid: str, years, adjust: str = "raw") -> dict:
    """批量获取多年年末收盘价：先单次区间抓取，截断缺失年份逐年补抓并缓存。"""
    import datetime

    current_year = datetime.date.today().year
    prices = {}
    missing = []
    for year in sorted({int(y) for y in years}):
        cache_key = (secid, year, adjust)
        if year < current_year and cache_key in _YEAR_END_CACHE:
            prices[year] = _YEAR_END_CACHE[cache_key]
        else:
            missing.append(year)

    if not missing:
        return prices

    # 东财熔断中时直接逐年走兜底：腾讯单次最多 320 条日 K，多年区间必截断。
    last_by_year = {}
    if len(missing) == 1 or time.time() >= _em_circuit["open_until"]:
        klines = fetch_index_kline(
            secid, "%d0101" % missing[0], "%d1231" % missing[-1], adjust
        )
        for row in klines:
            date = row.get("date") or ""
            if len(date) >= 4 and date[:4].isdigit():
                last_by_year[int(date[:4])] = row.get("close")

    for year in missing:
        price = last_by_year.get(year)
        if price is None:
            price, _ = get_year_end_close(secid, year, adjust)
        prices[year] = price
        if price is not None and year < current_year:
            _YEAR_END_CACHE[(secid, year, adjust)] = price
    return prices


def get_index_current(secid: str):
    klines = fetch_index_kline(secid, "19900101", time.strftime("%Y%m%d"))
    if klines:
        return klines[-1]["close"], klines[-1]["date"]
    return None, None
