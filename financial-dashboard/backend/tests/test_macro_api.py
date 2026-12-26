"""宏观分析 API 契约：三市场年度市值 / GDP / 巴菲特指数。"""
import pytest

from app.domain.errors import InternalError
from app.domain.macro import MARKETS, seed_rows
from app.services.macro import MacroService


def test_buffett_endpoint_returns_three_markets(client):
    resp = client.get("/api/macro/buffett")
    assert resp.status_code == 200
    body = resp.json()
    assert body["source"] == "World Bank Open Data"
    assert body["unit"] == "current US$"
    assert [m["key"] for m in body["markets"]] == [m["key"] for m in MARKETS]
    assert [m["label"] for m in body["markets"]] == ["美国", "中国", "全球"]

    for market in body["markets"]:
        points = market["points"]
        assert len(points) >= 20
        assert [p["year"] for p in points] == sorted(p["year"] for p in points)
        assert market["latest"] == points[-1]
        for point in points:
            assert point["market_cap"] > 0
            assert point["gdp"] > 0
            assert point["ratio"] == pytest.approx(
                round(point["market_cap"] / point["gdp"] * 100, 2)
            )


def test_seed_loaded_only_once_and_refresh_replaces_rows(client, db_session):
    """首次 GET 自动载入种子；刷新失败时保留已有数据。"""
    from app.models.models import MacroMarketCap

    first = client.get("/api/macro/buffett").json()
    assert db_session.query(MacroMarketCap).count() == len(seed_rows())

    def broken_fetcher():
        raise InternalError("世界银行数据抓取失败")

    service = MacroService(db_session, fetcher=broken_fetcher)
    with pytest.raises(InternalError):
        service.refresh()
    assert db_session.query(MacroMarketCap).count() == len(seed_rows())
    assert client.get("/api/macro/buffett").json()["markets"] == first["markets"]


def test_refresh_endpoint_updates_data(client, db_session, monkeypatch):
    from app.api import macro as macro_api
    from app.models.models import MacroMarketCap

    client.get("/api/macro/buffett")
    replacement = [
        {"market": "US", "year": 2025, "market_cap": 300.0, "gdp": 100.0},
        {"market": "CN", "year": 2025, "market_cap": 60.0, "gdp": 100.0},
        {"market": "WLD", "year": 2025, "market_cap": 120.0, "gdp": 100.0},
    ]
    monkeypatch.setattr(macro_api, "default_fetcher", lambda: replacement)
    resp = client.post("/api/macro/buffett/refresh")
    assert resp.status_code == 200
    assert db_session.query(MacroMarketCap).count() == 3
    us = [m for m in resp.json()["markets"] if m["key"] == "US"][0]
    assert us["latest"]["ratio"] == 300.0


def test_refresh_endpoint_reports_failure_without_losing_data(client, monkeypatch):
    from app.api import macro as macro_api

    client.get("/api/macro/buffett")
    before = client.get("/api/macro/buffett").json()

    def broken_fetcher():
        raise InternalError("世界银行数据抓取失败，已保留现有数据")

    monkeypatch.setattr(macro_api, "default_fetcher", broken_fetcher)
    resp = client.post("/api/macro/buffett/refresh")
    assert resp.status_code == 500
    assert "抓取失败" in resp.json()["detail"]
    assert client.get("/api/macro/buffett").json() == before
