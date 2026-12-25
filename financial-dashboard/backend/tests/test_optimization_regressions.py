"""本次数据修复与性能优化的回归测试。"""
import datetime
from types import SimpleNamespace

import pytest

from app.domain.dividend import aggregate_dividend_by_year
from app.domain.pnl import summarize_portfolio
from app.infra import kline, market_data
from app.services import company_data, fx, valuation as valuation_service
from tests.test_valuation_sources import FakeResponse, _tencent_body


def test_fx_non_success_never_caches_one_and_preserves_previous(monkeypatch):
    orig = dict(fx._cache)
    fx._cache.update({"rates": {"USD": 7.15, "HKD": 0.91, "CNY": 1.0}, "timestamp": 0.0, "ok": True})
    try:
        def fake_get(url, timeout=10):
            if url.endswith("/USD"):
                return FakeResponse(payload={"result": "error"})
            return FakeResponse(payload={"result": "success", "rates": {"CNY": 0.93}})

        monkeypatch.setattr(fx.requests, "get", fake_get)
        got = fx.get_exchange_rates(force=True)
        assert got["USD"] == pytest.approx(7.15)
        assert got["HKD"] == pytest.approx(0.93)
        assert fx._cache["ok"] is False
    finally:
        fx._cache.update(orig)


def test_summarize_portfolio_deducts_fee_and_excludes_unpaired_from_profit():
    rows = [
        {"market": "A股", "shares": 100, "avg_cost": 10.0, "last_price": 12.0, "fee": 5.0},
        # 有成本缺现价：不得计入 -100% 假亏损
        {"market": "A股", "shares": 100, "avg_cost": 20.0, "last_price": None, "fee": 0.0},
        # 有现价缺成本：仍计入总资产，不得把全部市值当盈利
        {"market": "A股", "shares": 100, "avg_cost": None, "last_price": 30.0, "fee": 0.0},
    ]
    res = summarize_portfolio(rows, {"CNY": 1.0})
    assert res["grand_total"] == pytest.approx(4200.0)
    assert res["grand_cost"] == pytest.approx(3000.0)
    # 配对持仓：市值 1200 - 成本 1000 - 手续费 5 = 195
    assert res["grand_profit"] == pytest.approx(195.0)
    assert res["grand_profit_rate"] == pytest.approx(19.5)


def test_ytd_denominator_excludes_positions_without_base_price(db_session, monkeypatch):
    valuation_service._YTD_CACHE.update({"ts": 0, "ok": False, "data": None})
    valuation_service._KLINE_CACHE.clear()
    svc = valuation_service.ValuationService(db_session)
    positions = [
        SimpleNamespace(code="600519.SH", name="贵州茅台", market="A股", shares=100, last_price=110.0),
        SimpleNamespace(code="SPCX.O", name="SpaceX", market="美股", shares=100, last_price=100.0),
    ]
    monkeypatch.setattr(svc.portfolio, "list_chronological", lambda: positions)
    monkeypatch.setattr(svc, "_index_ytd", lambda name, secid, year: 5.0)
    monkeypatch.setattr(
        svc, "_year_start_price",
        lambda code: (100.0, "2025-12-31") if code == "600519.SH" else (None, None),
    )
    monkeypatch.setattr(valuation_service, "get_exchange_rates", lambda: {"USD": 7.0, "CNY": 1.0})

    res = svc._compute_ytd(2026)
    # SPCX.O 无基准价，不应把茅台的 +10% 稀释掉
    assert res["portfolio_ytd"] == pytest.approx(10.0)


def test_look_through_normalizes_code_pairs_realtime_price_and_caches(db_session, monkeypatch):
    valuation_service._LT_CACHE.update({"ts": 0, "data": None})
    valuation_service._KLINE_CACHE.clear()
    svc = valuation_service.ValuationService(db_session)
    company = SimpleNamespace(id=1, code="300750.SZ", name="宁德时代", currency="CNY")
    metric = SimpleNamespace(company_id=1, report_year=2025, net_profit=1000.0, net_profit_yoy=20.0)
    pos = SimpleNamespace(code="300750", name="宁德时代", market="A股", shares=10, last_price=50.0)

    monkeypatch.setattr(svc.companies, "all", lambda: [company])
    monkeypatch.setattr(svc.metrics, "annual_all", lambda: [metric])
    monkeypatch.setattr(svc.portfolio, "list_chronological", lambda: [pos])
    calls = {"n": 0}

    def fake_rt(code):
        calls["n"] += 1
        return {"price": 100.0, "market_cap": 10000.0, "pe_ttm": 10.0}

    monkeypatch.setattr(valuation_service.market_data, "fetch_realtime_valuation", fake_rt)
    monkeypatch.setattr(svc, "_year_start_price", lambda code: (80.0, "2025-12-31"))

    first = svc.look_through()
    second = svc.look_through()
    assert len(first["items"]) == 1
    item = first["items"][0]
    assert item["code"] == "300750.SZ"
    # 总股本 = 10000 / 100 = 100，持股 10 股 => 占比 10%，非用旧价 50 算出的 5%
    assert item["ownership_pct"] == pytest.approx(10.0)
    assert item["my_profit"] == pytest.approx(100.0)
    assert second["items"] == first["items"]
    assert calls["n"] == 1


def test_tencent_symbol_normalizes_bare_a_share_code():
    assert market_data._tencent_symbol("300750") == "sz300750"
    assert market_data._tencent_symbol("600519") == "sh600519"


def test_fetch_last_close_price_respects_open_circuit(monkeypatch):
    orig = market_data._push2_circuit
    market_data._push2_circuit = {"fail": 10, "open_until": market_data.time.time() + 999}
    try:
        def dispatch(url, *a, **k):
            if "push2.eastmoney.com" in url:
                raise AssertionError("熔断期间不应再请求 push2")
            return FakeResponse(content=_tencent_body("宁德时代", 250.0, {30: "20261225150000"}))

        monkeypatch.setattr(market_data.requests, "get", dispatch)
        price, date_str = market_data.fetch_last_close_price("300750")
        assert price == pytest.approx(250.0)
        assert date_str == "2026-12-25"
    finally:
        market_data._push2_circuit = orig


def test_dividend_progress_filters_unimplemented_rows(monkeypatch):
    today = datetime.date.today().strftime("%Y-%m-%d")
    rows = [
        {"REPORT_DATE": "2025-12-31", "EX_DIVIDEND_DATE": today, "PRETAX_BONUS_RMB": "10", "ASSIGN_PROGRESS": "实施分配"},
        {"REPORT_DATE": "2025-12-31", "EX_DIVIDEND_DATE": today, "PRETAX_BONUS_RMB": "999", "ASSIGN_PROGRESS": "董事会预案"},
    ]
    assert aggregate_dividend_by_year(rows)[2025] == pytest.approx(1.0)

    orig = market_data._dividend_cache
    market_data._dividend_cache = {"data": {}, "timestamp": 0}
    try:
        monkeypatch.setattr(market_data, "fetch_dividend_records", lambda code: rows)
        assert market_data.fetch_dividend_yield("600519.SH") == pytest.approx(1.0)
    finally:
        market_data._dividend_cache = orig


def test_get_year_end_closes_batches_single_request_and_caches(monkeypatch):
    kline._YEAR_END_CACHE.clear()
    calls = []

    def fake_fetch(secid, beg, end, adjust="qfq"):
        calls.append((secid, beg, end, adjust))
        return [
            {"date": "2022-12-30", "close": 100.0},
            {"date": "2023-12-29", "close": 120.0},
            {"date": "2024-12-31", "close": 150.0},
        ]

    monkeypatch.setattr(kline, "fetch_index_kline", fake_fetch)
    first = kline.get_year_end_closes("1.600519", [2022, 2023, 2024], adjust="raw")
    second = kline.get_year_end_closes("1.600519", [2022, 2023, 2024], adjust="raw")
    assert first == second == {2022: 100.0, 2023: 120.0, 2024: 150.0}
    assert calls == [("1.600519", "20220101", "20241231", "raw")]


def test_get_year_end_closes_backfills_truncated_years(monkeypatch):
    """模拟腾讯兜底只返回近 320 条日 K：截断的早年必须逐年补抓并缓存。"""
    kline._YEAR_END_CACHE.clear()
    orig_circuit = dict(kline._em_circuit)
    kline._em_circuit.update({"fail": 0, "open_until": 0})
    calls = []
    year_prices = {2022: 1727.0, 2023: 1726.0, 2024: 1524.0, 2025: 1349.16}
    try:
        def fake_fetch(secid, beg, end, adjust="qfq"):
            calls.append((beg, end))
            # 长区间模拟腾讯 320 条截断：只返回 2024 和 2025
            if beg[:4] != end[:4]:
                return [
                    {"date": "2024-12-31", "close": year_prices[2024]},
                    {"date": "2025-12-31", "close": year_prices[2025]},
                ]
            y = int(beg[:4])
            return [{"date": f"{y}-12-29", "close": year_prices[y]}]

        monkeypatch.setattr(kline, "fetch_index_kline", fake_fetch)
        got = kline.get_year_end_closes("1.600519", [2022, 2023, 2024, 2025], adjust="raw")
        assert got == year_prices
        assert ("20220101", "20221231") in calls
        assert ("20230101", "20231231") in calls
        calls.clear()
        assert kline.get_year_end_closes("1.600519", [2022, 2023, 2024, 2025], adjust="raw") == year_prices
        assert calls == []
    finally:
        kline._em_circuit.update(orig_circuit)


def test_hk_h1_qoq_uses_previous_year_h2():
    index = {
        (2024, "h2"): {"revenue": 200.0, "gross_profit": 100.0, "net_profit": 50.0},
        (2025, "h1"): {"revenue": 240.0, "gross_profit": 120.0, "net_profit": 60.0},
    }
    derived = company_data._derived_fields(
        {"report_year": 2025, "report_type": "h1", "revenue": 240.0, "gross_profit": 120.0, "net_profit": 60.0},
        index,
        is_quarterly=True,
    )
    assert derived["revenue_qoq"] == pytest.approx(20.0)
    assert derived["net_profit_qoq"] == pytest.approx(20.0)
