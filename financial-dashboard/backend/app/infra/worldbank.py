"""世界银行开放数据防腐层（I/O 边界）。

把 World Bank API 的指标响应转换成领域层的 (market, year, market_cap, gdp) 行。
领域层与展示层不感知 API 的 countryiso3code / indicator 结构。
"""
import requests

from app.domain.errors import InternalError
from app.domain.macro import INDICATORS, MARKETS

API_BASE = "https://api.worldbank.org/v2"
COUNTRY_TO_MARKET = {m["country"]: m["key"] for m in MARKETS}
COUNTRIES = ";".join(m["country"] for m in MARKETS)


def parse_indicator_payload(payload) -> dict:
    """世界银行 [meta, rows] 响应 → {(iso3, year): numeric_value}。"""
    if not isinstance(payload, list) or len(payload) < 2 or not payload[1]:
        return {}
    result = {}
    for row in payload[1]:
        value = row.get("value")
        if value is None or row.get("countryiso3code") not in COUNTRY_TO_MARKET:
            continue
        try:
            result[(row["countryiso3code"], int(row["date"]))] = float(value)
        except (TypeError, ValueError):
            continue
    return result


def merge_rows(cap_map: dict, gdp_map: dict) -> list:
    """只保留市值与 GDP 均齐全的年度点，按市场与年份排序。"""
    rows = []
    for (iso3, year), cap in cap_map.items():
        gdp = gdp_map.get((iso3, year))
        if gdp is None or gdp <= 0 or cap < 0:
            continue
        rows.append({
            "market": COUNTRY_TO_MARKET[iso3],
            "year": year,
            "market_cap": cap,
            "gdp": gdp,
        })
    rows.sort(key=lambda r: (r["market"], r["year"]))
    return rows


def _fetch_indicator(indicator: str, timeout: float) -> dict:
    url = f"{API_BASE}/country/{COUNTRIES}/indicator/{indicator}"
    try:
        resp = requests.get(
            url,
            params={"format": "json", "per_page": 1000, "date": "1960:2026"},
            timeout=timeout,
        )
        resp.raise_for_status()
        return parse_indicator_payload(resp.json())
    except (requests.RequestException, ValueError) as exc:
        raise InternalError(f"世界银行数据抓取失败: {exc}") from exc


def fetch_buffett_rows(timeout: float = 15) -> list:
    """在线抓取三个市场的年度市值与 GDP；空结果视为失败。"""
    cap_map = _fetch_indicator(INDICATORS["market_cap"], timeout)
    gdp_map = _fetch_indicator(INDICATORS["gdp"], timeout)
    rows = merge_rows(cap_map, gdp_map)
    if not rows:
        raise InternalError("世界银行数据抓取失败: 未返回可用记录")
    return rows
