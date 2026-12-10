"""估值接口契约：锁定响应结构与净现比口径。

外部行情与财报抓取全部打桩，只验证「聚合与映射」这一段。
"""
import pytest


@pytest.fixture
def company(db_session):
    from app.models.models import Company

    record = Company(code="600519.SH", name="贵州茅台", exchange="A股", currency="CNY")
    db_session.add(record)
    db_session.commit()
    db_session.refresh(record)
    return record


@pytest.fixture
def stubbed_market(monkeypatch):
    from app.services import valuation as service

    monkeypatch.setattr(
        service.market_data, "fetch_realtime_valuation",
        lambda code: {"price": 1700.0, "market_cap": 1e12, "pe_ttm": 25.0,
                      "pe_static": 24.0, "pe_dynamic": None, "pb": 8.0},
    )
    monkeypatch.setattr(service.market_data, "fetch_dividend_yield", lambda code: 30.0)
    monkeypatch.setattr(
        service.fundamentals, "fetch_quality_metrics",
        lambda code: {2025: {"roe": 30.0, "operating_cash": 800.0, "cash": 100.0}},
    )
    monkeypatch.setattr(service, "get_fx_rate", lambda src, dst: 1.0)


def test_unknown_company_returns_error(client):
    assert client.get("/api/valuation", params={"code": "999999.SH"}).json() == {
        "error": "company not found"
    }


def test_snapshot_shape_and_ratios(client, company, db_session, stubbed_market):
    from app.models.models import CoreMetric

    db_session.add(CoreMetric(company_id=company.id, report_year=2025,
                              report_type="annual", net_profit=400.0))
    db_session.commit()

    body = client.get("/api/valuation", params={"code": "600519.SH"}).json()

    assert body["code"] == "600519.SH"
    assert body["report_currency"] == "CNY"
    assert body["quote_currency"] == "CNY"
    assert body["currency"] == "CNY"          # 向后兼容字段

    realtime = body["realtime"]
    assert realtime["dividend_yield"] == pytest.approx(1.76)   # 30 / 1700 * 100
    assert realtime["market_cap_in_report_currency"] == pytest.approx(1e12)

    assert len(body["quality"]) == 1
    row = body["quality"][0]
    assert row["year"] == 2025
    assert row["net_cash_ratio"] == pytest.approx(2.0)          # 800 / 400
    assert set(row) == {
        "year", "roe", "roic", "debt_asset_ratio", "net_cash_ratio",
        "cash", "interest_debt", "operating_cash", "eps", "bps",
    }


def test_quality_missing_net_profit_yields_none(client, company, stubbed_market):
    body = client.get("/api/valuation", params={"code": "600519.SH"}).json()
    assert body["quality"][0]["net_cash_ratio"] is None
