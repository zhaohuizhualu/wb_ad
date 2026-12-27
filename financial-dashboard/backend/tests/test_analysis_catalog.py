"""全站财务分析指标候选目录：领域规则与搜索口径。"""
import pytest


def test_catalog_is_rich_unique_and_well_formed():
    from app.domain.analysis_catalog import analysis_metrics

    metrics = analysis_metrics()
    keys = [m["key"] for m in metrics]
    assert len(keys) == len(set(keys))
    assert len(metrics) >= 45

    for m in metrics:
        assert m["label"] and m["description"] and m["formula"]
        assert m["category"] in CATEGORIES
        assert m["status"] in ("ready", "planned")
        assert isinstance(m["aliases"], list)
        assert isinstance(m["markets"], list)
        if m["status"] == "ready":
            assert m["source"], f"{m['key']} 缺少数据源说明"
        else:
            assert m["reason"], f"{m['key']} 缺少待接入原因"


CATEGORIES = {
    "规模", "盈利", "成长", "偿债", "营运", "现金流",
    "每股", "分红", "估值", "复合",
}


def test_catalog_contains_existing_core_and_dividend_metrics():
    from app.domain.analysis_catalog import metric_by_key

    for key in (
        "revenue", "gross_profit", "net_profit", "gross_margin", "net_margin",
        "free_cash_flow", "revenue_yoy", "gross_profit_yoy", "net_profit_yoy",
        "dividend_yield", "dividend_amount",
    ):
        assert metric_by_key(key) is not None, key


def test_catalog_has_both_ready_and_planned_candidates():
    from app.domain.analysis_catalog import analysis_metrics

    metrics = analysis_metrics()
    ready = [m for m in metrics if m["status"] == "ready"]
    planned = [m for m in metrics if m["status"] == "planned"]
    assert len(ready) >= 35
    assert len(planned) >= 5


def test_search_matches_label_alias_key_and_formula_case_insensitively():
    from app.domain.analysis_catalog import search_metrics

    assert "roe" in [m["key"] for m in search_metrics("ROE")]
    assert "roe" in [m["key"] for m in search_metrics("净资产收益率")]
    assert "debt_asset_ratio" in [m["key"] for m in search_metrics("资产负债率")]
    assert "dividend_yield" in [m["key"] for m in search_metrics("股息")]
    assert "pe_ttm" in [m["key"] for m in search_metrics("市盈率")]
    assert search_metrics("绝对不存在的指标名") == []


def test_search_filters_by_category_status_and_market():
    from app.domain.analysis_catalog import search_metrics

    assert all(m["category"] == "偿债" for m in search_metrics(category="偿债"))
    assert search_metrics(category="偿债")[0]["label"]
    assert all(m["status"] == "planned" for m in search_metrics(status="planned"))
    us = search_metrics(market="美股")
    assert us and all("美股" in m["markets"] or not m["markets"] for m in us)


def test_categories_and_summary_are_consistent():
    from app.domain.analysis_catalog import categories, summary

    cats = categories()
    assert "盈利" in cats and "估值" in cats
    stat = summary()
    assert stat["total"] == stat["ready"] + stat["planned"]
    assert stat["total"] >= 45
