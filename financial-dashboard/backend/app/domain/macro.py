"""宏观市场估值（领域层，纯数据规则，无 I/O）。

巴菲特指数 = 上市公司总市值 ÷ GDP × 100%。
三个市场统一采用世界银行现价美元年度口径：
- CM.MKT.LCAP.CD：Market capitalization of listed domestic companies (current US$)
- NY.GDP.MKTP.CD：GDP (current US$)

美国与全球自 1975 年起、中国自 2003 年起有该口径的完整年度记录。
统一口径与币种使三个市场可横向比较，避免混用本币与汇率造成断点。
"""
import json
from pathlib import Path
from typing import Optional

MARKETS = [
    {
        "key": "US",
        "label": "美国",
        "country": "USA",
        "desc": "美国上市公司总市值 ÷ 美国 GDP",
    },
    {
        "key": "CN",
        "label": "中国",
        "country": "CHN",
        "desc": "中国境内上市公司总市值 ÷ 中国 GDP",
    },
    {
        "key": "WLD",
        "label": "全球",
        "country": "WLD",
        "desc": "全球上市公司总市值 ÷ 全球 GDP",
    },
]

SOURCE_NAME = "World Bank Open Data"
SOURCE_URL = "https://data.worldbank.org/indicator/CM.MKT.LCAP.CD"
INDICATORS = {
    "market_cap": "CM.MKT.LCAP.CD",
    "gdp": "NY.GDP.MKTP.CD",
}
UNIT = "current US$"
SEED_PATH = Path(__file__).resolve().parents[1] / "data" / "buffett_indicator.json"


def market_by_key(key: str) -> dict:
    for market in MARKETS:
        if market["key"] == key:
            return market
    raise ValueError(f"未知市场: {key}")


def ratio_pct(market_cap, gdp) -> Optional[float]:
    """市值/GDP 百分比；分母缺失或非正时返回 None（不代表 0）。"""
    if market_cap is None or gdp is None:
        return None
    cap, base = float(market_cap), float(gdp)
    if cap < 0 or base <= 0:
        return None
    return round(cap / base * 100, 2)


def build_series(rows, market_key: str) -> list:
    """把某市场的市值/GDP 行整理成按年升序的年度点，并计算比值。"""
    points = []
    for row in rows:
        if row.get("market") != market_key:
            continue
        points.append({
            "year": int(row["year"]),
            "market_cap": float(row["market_cap"]),
            "gdp": float(row["gdp"]),
            "ratio": ratio_pct(row["market_cap"], row["gdp"]),
        })
    points.sort(key=lambda p: p["year"])
    return points


def seed_meta() -> dict:
    """随代码发布的静态快照元信息。"""
    data = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    return {
        "source": data.get("source", SOURCE_NAME),
        "source_url": data.get("source_url", SOURCE_URL),
        "indicators": data.get("indicators", INDICATORS),
        "unit": data.get("unit", UNIT),
        "last_updated": data.get("last_updated"),
        "fetched_at": data.get("fetched_at"),
    }


def seed_rows() -> list:
    """首次访问时载入的年度数据（世界银行快照，可离线工作）。"""
    data = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    rows = []
    for market_key, points in data["markets"].items():
        for point in points:
            rows.append({
                "market": market_key,
                "year": int(point["year"]),
                "market_cap": float(point["market_cap"]),
                "gdp": float(point["gdp"]),
            })
    return rows


def build_response(rows, meta: dict) -> dict:
    """按固定市场顺序组装对外响应。"""
    markets = []
    for market in MARKETS:
        series = build_series(rows, market["key"])
        markets.append({
            "key": market["key"],
            "label": market["label"],
            "desc": market["desc"],
            "points": series,
            "latest": series[-1] if series else None,
        })
    return {**meta, "markets": markets}
