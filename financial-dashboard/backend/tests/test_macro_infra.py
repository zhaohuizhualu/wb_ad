"""世界银行防腐层解析契约。"""
from app.infra.worldbank import merge_rows, parse_indicator_payload


def _payload(iso3, year, value):
    return [{
        "indicator": {"id": "CM.MKT.LCAP.CD"},
        "countryiso3code": iso3,
        "date": str(year),
        "value": value,
    }]


def test_parse_payload_keeps_known_countries_and_numeric_values():
    rows = _payload("USA", 2024, 62.0) + _payload("CHN", 2024, 11.0) + _payload("XXX", 2024, 9.0)
    parsed = parse_indicator_payload([{"lastupdated": "2026-12-16"}, rows])
    assert parsed == {("USA", 2024): 62.0, ("CHN", 2024): 11.0}


def test_parse_payload_tolerates_empty_and_null():
    assert parse_indicator_payload([{}, None]) == {}
    assert parse_indicator_payload([{}, _payload("USA", 2024, None)]) == {}


def test_merge_rows_requires_both_series_and_maps_market_keys():
    cap = {("USA", 2025): 68.0, ("CHN", 2025): 15.0, ("WLD", 2025): 141.0}
    gdp = {("USA", 2025): 30.0, ("CHN", 2025): 19.0}  # WLD 缺 GDP
    rows = merge_rows(cap, gdp)
    assert [(r["market"], r["year"]) for r in rows] == [("CN", 2025), ("US", 2025)]
    assert rows[0]["gdp"] == 19.0
