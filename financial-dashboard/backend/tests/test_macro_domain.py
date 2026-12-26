"""宏观巴菲特指数领域规则契约（纯函数，无 I/O）。"""
import pytest

from app.domain.macro import (
    MARKETS,
    build_series,
    market_by_key,
    ratio_pct,
    seed_rows,
)


def test_markets_order_and_labels():
    """三个市场按美国、中国、全球固定顺序展示。"""
    assert [(m["key"], m["label"]) for m in MARKETS] == [
        ("US", "美国"), ("CN", "中国"), ("WLD", "全球"),
    ]
    assert market_by_key("CN")["country"] == "CHN"


@pytest.mark.parametrize("cap,gdp,expected", [
    (140.0, 100.0, 140.0),
    (79.54, 100.0, 79.54),
    (50.0, 0.0, None),
    (50.0, None, None),
    (None, 100.0, None),
    (-1.0, 100.0, None),
])
def test_ratio_pct_handles_missing_and_invalid(cap, gdp, expected):
    assert ratio_pct(cap, gdp) == expected


def test_build_series_sorts_by_year_and_computes_ratio():
    rows = [
        {"market": "US", "year": 2025, "market_cap": 200.0, "gdp": 100.0},
        {"market": "US", "year": 2024, "market_cap": 150.0, "gdp": 100.0},
        {"market": "US", "year": 2023, "market_cap": 100.0, "gdp": 0.0},
    ]
    series = build_series(rows, "US")
    assert [p["year"] for p in series] == [2023, 2024, 2025]
    assert [p["ratio"] for p in series] == [None, 150.0, 200.0]


def test_seed_rows_cover_three_markets_with_real_history():
    rows = seed_rows()
    by_market = {}
    for row in rows:
        by_market.setdefault(row["market"], []).append(row)
    assert set(by_market) == {"US", "CN", "WLD"}
    assert len(by_market["US"]) >= 45
    assert len(by_market["CN"]) >= 20
    assert len(by_market["WLD"]) >= 45
    for market, items in by_market.items():
        years = [i["year"] for i in items]
        assert years == sorted(years)
        assert len(years) == len(set(years))
        for item in items:
            assert item["gdp"] > 0 and item["market_cap"] > 0
        for point in build_series(items, market):
            assert point["ratio"] == pytest.approx(
                round(point["market_cap"] / point["gdp"] * 100, 2)
            )
