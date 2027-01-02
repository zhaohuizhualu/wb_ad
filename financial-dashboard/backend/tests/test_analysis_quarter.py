"""全站财务分析的季度口径：公司详情页「其他指标趋势」年度/季度切换的数据基础。"""
from types import SimpleNamespace

from app.domain.analysis_quarter import core_quarter_rows, merge_quarter_rows
from app.infra.analysis_source import extract_quarter_rows
from app.services.company_data import _quarterly_rows

BASE = "/api/analysis"


def _core(year, report_type, **fields):
    data = {
        "report_year": year,
        "report_type": report_type,
        "revenue": None, "gross_profit": None, "net_profit": None,
        "gross_margin": None, "net_margin": None, "free_cash_flow": None,
        "revenue_yoy": None, "gross_profit_yoy": None, "net_profit_yoy": None,
        "revenue_qoq": None, "gross_profit_qoq": None, "net_profit_qoq": None,
    }
    data.update(fields)
    return SimpleNamespace(**data)


def test_core_quarter_rows_map_core_fields_to_labeled_points():
    records = [
        _core(2024, "q2", revenue=200.0, gross_profit=100.0,
              net_profit=50.0, revenue_qoq=-10.0),
        _core(2024, "q1", revenue=220.0, gross_profit=110.0,
              net_profit=60.0, revenue_qoq=5.0),
        _core(2024, "annual", revenue=900.0),
    ]
    rows = core_quarter_rows(records)
    by_key_label = {(r["metric_key"], r["period_label"]): r["value"] for r in rows}
    assert by_key_label[("revenue", "2024Q1")] == 220.0
    assert by_key_label[("revenue", "2024Q2")] == 200.0
    assert by_key_label[("revenue_qoq", "2024Q2")] == -10.0
    assert by_key_label[("operating_cost", "2024Q1")] == 110.0
    assert all(r["period_label"] != "2024ANNUAL" for r in rows)


def test_core_quarter_rows_carry_free_cash_flow():
    records = [_core(2024, "q3", free_cash_flow=88.8)]
    rows = core_quarter_rows(records)
    assert {(r["metric_key"], r["value"]) for r in rows} == {("free_cash_flow", 88.8)}


def test_quarterly_rows_persist_free_cash_flow():
    """季度入库结构必须带上 FCF——曾被硬编码成 None，季度切换永远缺数据。"""
    fetcher = SimpleNamespace(
        get_quarterly_metrics=lambda data: [
            {"label": "2024Q1", "revenue": 100.0, "gross_profit": 40.0,
             "net_profit": 20.0, "gross_margin": 40.0, "net_margin": 20.0,
             "free_cash_flow": 5.0},
        ]
    )
    rows = _quarterly_rows(fetcher, {"income_quarter": {}})

    assert rows[0]["report_type"] == "q1"
    assert rows[0]["free_cash_flow"] == 5.0


def test_extract_quarter_rows_skips_annual_and_keeps_quarter_labels():
    rows = [
        {"REPORT_DATE": "2024-12-31", "REPORT_TYPE": "年报",
         "TOTALOPERATEREVE": 1000.0, "ROEJQ": 30.0},
        {"REPORT_DATE": "2024-03-31", "REPORT_TYPE": "一季报",
         "TOTALOPERATEREVE": 300.0, "ROEJQ": 8.5},
        {"REPORT_DATE": "2024-06-30", "REPORT_TYPE": "中报",
         "TOTALOPERATEREVE": 600.0, "ROEJQ": 17.0},
    ]
    result = extract_quarter_rows("A股", rows)
    by_key_label = {(r["metric_key"], r["period_label"]): r["value"] for r in result}
    assert by_key_label[("roe", "2024Q1")] == 8.5
    assert by_key_label[("roe", "2024H1")] == 17.0
    assert ("roe", "2024") not in by_key_label
    assert by_key_label[("revenue", "2024H1")] == 600.0


def test_extract_quarter_rows_supports_us_fiscal_quarters_and_hk_half_year():
    us = [{"REPORT_TYPE": "2025/Q3", "REPORT_DATE": "2025-05-31",
           "OPERATE_INCOME": 100.0, "ROE_AVG": 12.0}]
    us_rows = extract_quarter_rows("美股", us)
    assert ("roe", "2025Q3") in {(r["metric_key"], r["period_label"]) for r in us_rows}

    hk = [
        {"REPORT_DATE": "2024-06-30", "REPORT_TYPE": "中报", "ROE_AVG": 6.0},
        {"REPORT_DATE": "2024-12-31", "REPORT_TYPE": "年报", "ROE_AVG": 14.0},
    ]
    hk_rows = extract_quarter_rows("港股", hk)
    assert ("roe", "2024H1") in {(r["metric_key"], r["period_label"]) for r in hk_rows}
    assert ("roe", "2024H2") not in {(r["metric_key"], r["period_label"]) for r in hk_rows}


def test_merge_quarter_rows_dedupes_by_key_and_label_keeping_first():
    primary = [{"metric_key": "roe", "period_label": "2024Q1", "value": 8.5, "source": "core"}]
    secondary = [
        {"metric_key": "roe", "period_label": "2024Q1", "value": 99.0, "source": "eastmoney"},
        {"metric_key": "current_ratio", "period_label": "2024Q1", "value": 2.1, "source": "eastmoney"},
    ]
    merged = merge_quarter_rows(primary, secondary)
    assert len(merged) == 2
    assert next(r for r in merged if r["metric_key"] == "roe")["value"] == 8.5
    assert next(r for r in merged if r["metric_key"] == "current_ratio")["value"] == 2.1


def test_company_metrics_quarterly_uses_core_and_eastmoney_without_mixing(client, db_session, monkeypatch):
    from app.models.models import Company, CompanyMetricValue, CoreMetric
    from app.services import analysis as analysis_service

    company = Company(code="600519.SH", name="贵州茅台", exchange="A股", currency="CNY")
    db_session.add(company)
    db_session.commit()
    db_session.refresh(company)
    db_session.add(CompanyMetricValue(
        company_id=company.id, metric_key="roe", report_year=2025,
        value=32.5, unit="percent", source="test",
    ))
    db_session.add(CoreMetric(
        company_id=company.id, report_year=2024, report_type="q1",
        revenue=300.0, gross_profit=270.0, net_profit=150.0, revenue_qoq=5.0,
    ))
    db_session.add(CoreMetric(
        company_id=company.id, report_year=2025, report_type="annual",
        revenue=1000.0,
    ))
    db_session.commit()

    monkeypatch.setattr(
        analysis_service, "fetch_company_quarterly_metric_values",
        lambda code: [
            {"metric_key": "revenue", "period_label": "2024Q1", "value": 9999.0, "source": "eastmoney"},
            {"metric_key": "current_ratio", "period_label": "2024Q1", "value": 3.24, "source": "eastmoney"},
        ],
    )

    annual = client.get(f"{BASE}/company/600519.SH").json()
    assert annual["period"] == "annual"
    assert all("label" not in p for p in annual["metrics"][0]["points"])

    body = client.get(f"{BASE}/company/600519.SH", params={"period": "quarterly"}).json()
    assert body["period"] == "quarterly"
    by_key = {m["key"]: m for m in body["metrics"]}
    assert by_key["revenue"]["points"] == [{"label": "2024Q1", "year": 2024, "value": 300.0}]
    assert by_key["revenue"]["latest_year"] == 2024
    assert by_key["current_ratio"]["points"] == [{"label": "2024Q1", "year": 2024, "value": 3.24}]
    assert "operating_cost" in by_key


def test_company_metrics_rejects_unknown_period(client, db_session):
    from app.models.models import Company

    db_session.add(Company(code="AAPL.O", name="苹果", exchange="美股", currency="USD"))
    db_session.commit()
    assert client.get(f"{BASE}/company/AAPL.O", params={"period": "monthly"}).status_code == 400
