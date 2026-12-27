"""全站财务分析 API 契约：目录检索、指标详情、公司指标与刷新。"""
BASE = "/api/analysis"


def _seed(db_session, code="600519.SH", name="贵州茅台", roe_value=32.53):
    from app.models.models import Company, CompanyMetricValue

    company = Company(code=code, name=name, exchange="A股", currency="CNY")
    db_session.add(company)
    db_session.commit()
    db_session.refresh(company)
    rows = [
        (company.id, "roe", 2024, round(roe_value * 0.95, 2)),
        (company.id, "roe", 2025, roe_value),
        (company.id, "revenue", 2025, 172054171890.91),
        (company.id, "debt_asset_ratio", 2025, 16.42),
    ]
    for cid, key, year, val in rows:
        db_session.add(CompanyMetricValue(
            company_id=cid, metric_key=key, report_year=year,
            value=val, unit="percent" if key != "revenue" else "currency",
            source="test",
        ))
    db_session.commit()
    return company


def test_catalog_endpoint_filters_and_carries_coverage(client, db_session):
    _seed(db_session)
    body = client.get(f"{BASE}/catalog").json()
    assert body["summary"]["total"] >= 45
    assert body["summary"]["ready"] + body["summary"]["planned"] == body["summary"]["total"]
    keys = {m["key"] for m in body["metrics"]}
    assert "roe" in keys and "dupont_roe" in keys

    roe = next(m for m in body["metrics"] if m["key"] == "roe")
    assert roe["coverage"]["companies"] == 1
    assert roe["coverage"]["latest_year"] == 2025

    searched = client.get(f"{BASE}/catalog", params={"q": "净资产收益率"}).json()
    assert [m["key"] for m in searched["metrics"]] == ["roe"]

    planned = client.get(f"{BASE}/catalog", params={"status": "planned"}).json()
    assert planned["metrics"] and all(m["status"] == "planned" for m in planned["metrics"])


def test_metric_detail_returns_cross_company_series(client, db_session):
    _seed(db_session)
    _seed(db_session, "NVDA.O", "英伟达", 101.49)

    body = client.get(f"{BASE}/metric/roe").json()
    assert body["metric"]["key"] == "roe"
    assert body["unit"] == "percent"
    assert len(body["series"]) == 2
    by_code = {row["code"]: row for row in body["series"]}
    assert [p["year"] for p in by_code["600519.SH"]["points"]] == [2024, 2025]
    assert by_code["600519.SH"]["latest"] == 32.53
    assert by_code["NVDA.O"]["latest"] == 101.49


def test_metric_detail_supports_single_company_and_unknown_key(client, db_session):
    _seed(db_session)
    body = client.get(f"{BASE}/metric/roe", params={"code": "600519.SH"}).json()
    assert len(body["series"]) == 1
    assert body["series"][0]["name"] == "贵州茅台"

    assert client.get(f"{BASE}/metric/no_such_metric").status_code == 404
    empty = client.get(f"{BASE}/metric/dupont_roe").json()
    assert empty["series"] == []


def test_company_metrics_endpoint(client, db_session):
    _seed(db_session)
    body = client.get(f"{BASE}/company/600519.SH").json()
    assert body["code"] == "600519.SH"
    assert body["name"] == "贵州茅台"
    by_key = {m["key"]: m for m in body["metrics"]}
    assert by_key["roe"]["latest"] == 32.53
    assert [p["year"] for p in by_key["roe"]["points"]] == [2024, 2025]
    assert "revenue" in by_key

    assert client.get(f"{BASE}/company/NOPE.O").status_code == 404


def test_refresh_persists_eastmoney_and_core_metrics(client, db_session, monkeypatch):
    from app.models.models import Company, CoreMetric
    from app.services import analysis as analysis_service

    company = Company(code="600519.SH", name="贵州茅台", exchange="A股", currency="CNY")
    db_session.add(company)
    db_session.commit()
    db_session.refresh(company)
    db_session.add(CoreMetric(
        company_id=company.id, report_year=2025, report_type="annual",
        revenue=172054171890.91, gross_margin=91.18,
    ))
    db_session.commit()

    class FakeDividendHistory:
        def __init__(self, _db):
            pass

        def history(self, _code):
            return {"series": [{"year": 2025, "yield_pct": 3.5, "total_amount": 300.0}]}

    monkeypatch.setattr(analysis_service, "DividendHistoryService", FakeDividendHistory)
    monkeypatch.setattr(
        analysis_service, "fetch_company_metric_values",
        lambda code: [
            {"metric_key": "roe", "report_year": 2025, "value": 32.53},
            {"metric_key": "revenue", "report_year": 2025, "value": 1.0},
        ],
    )
    body = client.post(f"{BASE}/refresh", params={"code": "600519.SH"}).json()
    assert body["companies"] == 1
    assert body["values"] == 5
    assert body["failed"] == []

    roe = client.get(f"{BASE}/metric/roe").json()["series"][0]
    assert roe["latest"] == 32.53
    # core_metrics 的营收口径优先于东财原始值
    revenue = client.get(f"{BASE}/metric/revenue").json()["series"][0]
    assert revenue["latest"] == 172054171890.91
    # 分红历史同步进全站指标
    assert client.get(f"{BASE}/metric/dividend_yield").json()["series"][0]["latest"] == 3.5
    assert client.get(f"{BASE}/metric/dividend_amount").json()["series"][0]["latest"] == 300.0

    assert client.post(f"{BASE}/refresh", params={"code": "NOPE.O"}).status_code == 404
