"""东财三市场主指标字段映射与抓取纯规则测试。"""
MARKETS = ["A股", "港股", "美股"]


def test_field_maps_only_reference_known_ready_metrics():
    from app.domain.analysis_catalog import search_metrics
    from app.infra.analysis_fields import FIELD_MAPS, SCALES

    ready = {m["key"]: m for m in search_metrics(status="ready")}
    for market in MARKETS:
        assert market in FIELD_MAPS
        assert len(FIELD_MAPS[market]) >= 15
        for key, (field, scale) in FIELD_MAPS[market].items():
            assert key in ready, f"{market} 映射了未知或待接入指标 {key}"
            assert field and scale in SCALES


def test_shared_metrics_are_covered_across_all_three_markets():
    from app.infra.analysis_fields import FIELD_MAPS

    common = set(FIELD_MAPS["A股"]) & set(FIELD_MAPS["港股"]) & set(FIELD_MAPS["美股"])
    for key in ("revenue", "gross_profit", "net_profit", "roe", "roa",
                "gross_margin", "net_margin", "debt_asset_ratio", "current_ratio"):
        assert key in common, key


def test_extract_rows_scales_and_filters_annual_rows():
    from app.infra.analysis_source import extract_rows

    rows = [
        {"REPORT_TYPE": "年报", "REPORT_DATE": "2025-12-31", "ROEJQ": 32.53,
         "TOTALOPERATEREVE": 100.0, "MLR": 91.0,
         "TOTAL_SHARE": 1250081601, "JYXJLYYSR": 0.364385},
        {"REPORT_TYPE": "三季报", "REPORT_DATE": "2025-09-30", "ROEJQ": 24.47},
        {"REPORT_TYPE": "年报", "REPORT_DATE": "2024-12-31", "ROEJQ": None},
    ]
    out = extract_rows("A股", rows)
    by_key = {(r["metric_key"], r["report_year"]): r["value"] for r in out}
    assert by_key[("roe", 2025)] == 32.53
    assert ("roe", 2024) not in by_key
    assert ("roe", 2025) and len([r for r in out if r["metric_key"] == "roe"]) == 1
    assert by_key[("total_shares", 2025)] == 12.500816
    assert by_key[("ocf_to_revenue", 2025)] == 36.44
    assert by_key[("operating_cost", 2025)] == 9.0


def test_extract_rows_hk_and_us_year_rules():
    from app.infra.analysis_source import extract_rows

    hk = [
        {"DATE_TYPE_CODE": "001", "REPORT_DATE": "2025-12-31",
         "TOTAL_ASSETS_TDAYS": 1.58, "TOTAL_MARKET_CAP": 189245824746.3},
        {"DATE_TYPE_CODE": "002", "REPORT_DATE": "2025-06-30",
         "TOTAL_ASSETS_TDAYS": 0.8},
    ]
    hk_out = {(r["metric_key"]): r["value"] for r in extract_rows("港股", hk)}
    assert round(hk_out["total_assets_days"], 2) == 231.01
    assert round(hk_out["market_cap"], 2) == 1892.46

    us = [
        {"REPORT_TYPE": "2026/FY", "REPORT_DATE": "2026-01-25", "ROE_AVG": 101.485},
        {"REPORT_TYPE": "2026/Q1", "REPORT_DATE": "2025-04-27", "ROE_AVG": 20},
    ]
    us_out = extract_rows("美股", us)
    assert len(us_out) == 1
    assert us_out[0]["metric_key"] == "roe" and us_out[0]["report_year"] == 2026
