"""筛选接口契约：本地库路径（港股/美股）可离线验证。"""
import pytest


@pytest.fixture
def seeded(db_session):
    from app.models.models import Company, CoreMetric

    company = Company(code="AAPL.O", name="苹果", exchange="美股", currency="USD")
    db_session.add(company)
    db_session.commit()
    db_session.refresh(company)
    for year, gm, nm, yoy in ((2024, 45.0, 25.0, 8.0), (2025, 47.0, 27.0, 10.0)):
        db_session.add(CoreMetric(
            company_id=company.id, report_year=year, report_type="annual",
            gross_margin=gm, net_margin=nm, revenue_yoy=yoy,
        ))
    db_session.commit()
    return company


def test_unsupported_market_returns_failure(client):
    body = client.get("/api/screener", params={"market": "B股", "start_year": 2024}).json()
    assert body["success"] is False
    assert body["results"] == []
    assert body["total"] == 0


def test_start_after_end_returns_failure(client):
    body = client.get("/api/screener", params={
        "market": "美股", "start_year": 2025, "end_year": 2024,
    }).json()
    assert body["success"] is False


def test_us_market_filters_from_local_db(client, seeded):
    body = client.get("/api/screener", params={
        "market": "美股", "start_year": 2024, "end_year": 2025, "gross_margin_min": 40,
    }).json()

    assert body["success"] is True
    assert body["total"] == 1
    row = body["results"][0]
    assert row["code"] == "AAPL.O"
    assert row["currency"] == "USD"
    assert row["year_range"] == "2024-2025"
    assert row["avg_gross_margin"] == pytest.approx(46.0)


def test_us_market_threshold_excludes(client, seeded):
    body = client.get("/api/screener", params={
        "market": "美股", "start_year": 2024, "end_year": 2025, "gross_margin_min": 50,
    }).json()
    assert body["total"] == 0


def test_hk_market_ignores_us_symbols(client, seeded):
    body = client.get("/api/screener", params={"market": "港股", "start_year": 2024}).json()
    assert body["total"] == 0
