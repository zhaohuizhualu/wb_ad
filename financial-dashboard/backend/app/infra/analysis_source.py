"""全站财务指标的外部抓取与口径归一（infra，防腐层）。

上游东财字段名、换算规则与市场差异封闭在本模块；对外只输出
``{metric_key, report_year, value}``，不向领域层泄漏任何东财细节。
"""
import re
import requests
from loguru import logger

from app.domain.securities import detect_market
from app.infra.analysis_fields import FIELD_MAPS

A_SHARE_URL = "https://datacenter.eastmoney.com/securities/api/data/get"
DATA_URL = "https://datacenter.eastmoney.com/securities/api/data/v1/get"
REPORT_NAMES = {
    "港股": "RPT_HKF10_FN_MAININDICATOR",
    "美股": "RPT_USF10_FN_GMAININDICATOR",
}
FY_PATTERN = re.compile(r"^(\d{4})/FY$")


def _number(value):
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if number == number and abs(number) != float("inf") else None


def _apply_scale(value: float, scale: str):
    if scale == "to_percent":
        return round(value * 100, 2)
    if scale == "to_yi":
        return round(value / 1e8, 6)
    if scale == "365_div":
        return round(365 / value, 2) if value else None
    return round(value, 4)


def _annual_year(market: str, row: dict):
    """判定是否年报行并返回会计年度；非年报返回 None。"""
    report_type = str(row.get("REPORT_TYPE") or "")
    if market == "A股":
        text = str(row.get("REPORT_DATE") or "")
        return int(text[:4]) if report_type == "年报" and len(text) >= 4 else None
    if market == "港股":
        if row.get("DATE_TYPE_CODE") == "001" or "年报" in report_type:
            text = str(row.get("REPORT_DATE") or "")
            return int(text[:4]) if len(text) >= 4 else None
        return None
    match = FY_PATTERN.match(report_type)
    return int(match.group(1)) if match else None


def extract_rows(market: str, rows: list) -> list:
    """把东财原始主指标行转成 ``(metric_key, year, value)`` 记录列表。

    同会计年度多份（重述/更正）按 REPORT_DATE 取最新；空值与异常值跳过。
    """
    field_map = FIELD_MAPS.get(market)
    if not field_map:
        return []

    latest = {}
    for row in rows or []:
        year = _annual_year(market, row)
        if year is None or year < 2015:
            continue
        date = str(row.get("REPORT_DATE") or "")
        key = (year, date)
        current = latest.get(year)
        if current is None or date >= current[0]:
            latest[year] = (date, row)

    result = []
    for year in sorted(latest, reverse=True):
        row = latest[year][1]
        for key, (field, scale) in field_map.items():
            raw = _number(row.get(field))
            if raw is None:
                continue
            value = _apply_scale(raw, scale)
            if value is None:
                continue
            result.append({"metric_key": key, "report_year": year, "value": value})
    result.extend(_derive_operating_cost(result))
    return result


def _derive_operating_cost(rows: list) -> list:
    """由同年度营业收入减毛利润派生营业成本，补齐主指标未直接给出的口径。"""
    by_year = {}
    for row in rows:
        if row["metric_key"] in ("revenue", "gross_profit"):
            by_year.setdefault(row["report_year"], {})[row["metric_key"]] = row["value"]
    derived = []
    for year, pair in by_year.items():
        if "revenue" in pair and "gross_profit" in pair:
            derived.append({
                "metric_key": "operating_cost",
                "report_year": year,
                "value": round(pair["revenue"] - pair["gross_profit"], 4),
            })
    return derived


def _request_rows(code: str, market: str) -> list:
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Referer": "https://data.eastmoney.com/",
    }
    secucode = code.upper()
    if market == "A股":
        url = A_SHARE_URL
        params = {
            "type": "RPT_F10_FINANCE_MAINFINADATA",
            "sty": "ALL",
            "filter": '(SECUCODE="%s")' % secucode,
            "p": 1, "ps": 300, "sr": "-1", "st": "REPORT_DATE",
            "source": "HSF10", "client": "PC",
        }
    else:
        url = DATA_URL
        params = {
            "reportName": REPORT_NAMES[market],
            "columns": "ALL",
            "filter": '(SECUCODE="%s")' % secucode,
            "pageNumber": 1, "pageSize": 300,
            "sortColumns": "REPORT_DATE", "sortTypes": "-1",
            "source": "F10", "client": "PC",
        }
    resp = requests.get(url, params=params, headers=headers, timeout=30)
    if resp.status_code != 200:
        logger.warning("抓取 {} 全站指标失败，状态码 {}", code, resp.status_code)
        return []
    result = resp.json().get("result")
    return (result or {}).get("data") or [] if isinstance(result, dict) else []


def fetch_company_metric_values(code: str) -> list:
    """抓取单个公司的年度候选指标值；失败返回空列表，不抛给调用方。"""
    market = detect_market(code or "")
    if market not in FIELD_MAPS:
        return []
    try:
        return extract_rows(market, _request_rows(code, market))
    except Exception as exc:
        logger.warning("抓取 {} 全站指标失败: {}", code, exc)
        return []
