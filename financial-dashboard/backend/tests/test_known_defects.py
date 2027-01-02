"""ADR 0004 五处已知缺陷的复现测试。

这五条测试在修复**之前必须是红的**。它们描述的是「正确行为」，
不是「当前行为」——因此不能靠修改断言来让它通过，只能改生产代码。

修复完成后本文件保留，作为回归防线：任何一处缺陷复发，对应测试立刻变红。
"""
import pytest

from types import SimpleNamespace


@pytest.fixture(autouse=True)
def _clear_valuation_caches(monkeypatch):
    """YTD 与 K 线缓存会跨测试污染，逐例清空。"""
    from app.services import valuation as service

    service._YTD_CACHE.update({"ts": 0, "ok": False, "data": None})
    service._KLINE_CACHE.clear()


# ----------------------------------------------------------------------
# 缺陷 1：YTD 按本币市值加权，明细表市值列误标人民币
# ----------------------------------------------------------------------
def test_ytd_weights_by_cny_value_not_local_currency(db_session, monkeypatch):
    from app.services import valuation as service

    svc = service.ValuationService(db_session)
    positions = [
        SimpleNamespace(code="600519.SH", name="贵州茅台", market="A股",
                        shares=10000, last_price=100.0),
        SimpleNamespace(code="NVDA.O", name="英伟达", market="美股",
                        shares=1000, last_price=100.0),
    ]
    monkeypatch.setattr(svc.portfolio, "list_chronological", lambda: positions)
    monkeypatch.setattr(svc, "_index_ytd", lambda name, secid, year: 10.0)
    monkeypatch.setattr(
        svc, "_year_start_price",
        lambda code: (90.9090909, "2025-12-31") if code.endswith(".SH")
        else (76.9230769, "2025-12-31"),
    )
    monkeypatch.setattr(
        service, "get_exchange_rates", lambda: {"USD": 7.2, "HKD": 0.92, "CNY": 1.0}
    )

    result = svc._compute_ytd(2026)
    detail = {d["code"]: d for d in result["details"]}

    # 美股 1000 股 × 100 USD，按 7.2 折算应为 720,000 人民币，而不是 100,000
    assert detail["NVDA.O"]["market_value_cny"] == pytest.approx(720000.0)
    assert detail["600519.SH"]["market_value_cny"] == pytest.approx(1000000.0)
    # 按人民币市值加权：(10%×100万 + 30%×72万) / 172万 ≈ 18.37%
    assert result["portfolio_ytd"] == pytest.approx(18.37)


def test_market_to_currency_mapping():
    """市场名 → 币种键的映射应当是纯函数，两处口径共用。"""
    from app.domain.securities import market_to_currency

    assert market_to_currency("A股") == "CNY"
    assert market_to_currency("港股") == "HKD"
    assert market_to_currency("美股") == "USD"
    # 未知市场回落本币，不能抛异常
    assert market_to_currency("其他") == "CNY"


# ----------------------------------------------------------------------
# 缺陷 2：不完整 K 线覆盖内置年初基准
# ----------------------------------------------------------------------
def test_index_base_ignores_incomplete_december_kline(db_session, monkeypatch):
    from app.services import valuation as service

    svc = service.ValuationService(db_session)
    monkeypatch.setattr(svc.kline_cache, "get", lambda key: None)
    # K 线只到 12 月 15 日，缺最后几个交易日 —— 不能拿它当「上年收盘」
    monkeypatch.setattr(
        service, "fetch_index_kline",
        lambda secid, start, end: [{"date": "2025-12-15", "close": 5000.0}],
    )

    value = svc._index_base("1.000300", 2026)

    assert value == 4629.94, "不完整 K 线不应覆盖内置基准 4629.94"


def test_index_base_accepts_full_december_kline(db_session, monkeypatch):
    """完整 K 线仍应采信——防止修复退化成「永远只用内置表」。"""
    from app.services import valuation as service

    svc = service.ValuationService(db_session)
    monkeypatch.setattr(svc.kline_cache, "get", lambda key: None)
    monkeypatch.setattr(
        service, "fetch_index_kline",
        lambda secid, start, end: [
            {"date": "2025-12-30", "close": 4700.0},
            {"date": "2025-12-31", "close": 4800.0},
        ],
    )

    assert svc._index_base("1.000300", 2026) == 4800.0


# ----------------------------------------------------------------------
# 缺陷 3：一条空 REPORT_DATE 让整家公司质量指标消失
# ----------------------------------------------------------------------
def test_a_share_quality_skips_row_without_report_date(wire_fundamentals):
    from app.infra import fundamentals

    good = {
        "REPORT_TYPE": "年报", "REPORT_DATE": "2024-12-31",
        "ROEJQ": "15.2", "EPSJB": "2.1",
    }
    bad = {"REPORT_TYPE": "年报", "REPORT_DATE": None, "ROEJQ": "99.0"}
    wire_fundamentals(main_rows=[good, bad])

    quality = fundamentals._fetch_a_share("600519.SH")

    # 不能抛 ValueError；坏行跳过，正常年份保留
    assert set(quality) == {2024}
    assert quality[2024]["roe"] == 15.2


@pytest.fixture
def wire_fundamentals(monkeypatch):
    from app.infra import fundamentals

    class Resp:
        status_code = 200

        def __init__(self, rows):
            self.rows = rows

        def json(self):
            return {"result": {"data": self.rows}}

    def apply(main_rows):
        monkeypatch.setattr(
            fundamentals.requests, "get", lambda *a, **k: Resp(main_rows)
        )
        monkeypatch.setattr(fundamentals, "_request", lambda *a, **k: [])
        monkeypatch.setattr("time.sleep", lambda *_: None)

    return apply


# ----------------------------------------------------------------------
# 缺陷 4：港股同财年多份年报，后到的旧记录覆盖新记录
# ----------------------------------------------------------------------
def test_hk_annual_uses_latest_report_date(monkeypatch):
    from app.infra.financials import EastMoneyFetcher

    fetcher = EastMoneyFetcher()
    monkeypatch.setattr("time.sleep", lambda *_: None)

    rows = [
        # 接口降序返回：新记录在前
        {"REPORT_DATE": "2024-12-31", "DATE_TYPE_CODE": "001", "REPORT_TYPE": "年报",
         "OPERATE_INCOME": "800000", "GROSS_PROFIT": "320000", "HOLDER_PROFIT": "96000"},
        # 后到的旧记录（重述前），当前实现会覆盖新值
        {"REPORT_DATE": "2024-06-30", "DATE_TYPE_CODE": "001", "REPORT_TYPE": "年报",
         "OPERATE_INCOME": "100", "GROSS_PROFIT": "10", "HOLDER_PROFIT": "1"},
    ]
    monkeypatch.setattr(
        fetcher, "_request",
        lambda report_name, code, page_size=200, extra_filter="":
            rows if "MAININDICATOR" in report_name else [],
    )

    data = fetcher._get_hk_data("00700.HK")

    assert data["income"][2024]["营业收入"] == "800000", " 재무重述后应取最新年报"


# ----------------------------------------------------------------------
# 缺陷 5：total 缺失时丢弃已取到的整页数据
# ----------------------------------------------------------------------
def test_screener_keeps_first_page_when_count_missing(monkeypatch):
    from app.infra import screener_source

    items = [{"SECUCODE": "600519.SH"}, {"SECUCODE": "000001.SZ"}]

    def fake_fetch_page(report_date, page):
        # 有数据但没返回 count —— 上游字段缺失是常见降级场景
        return report_date, page, items, 0

    monkeypatch.setattr(screener_source, "fetch_page", fake_fetch_page)

    result = screener_source.fetch_all_years([2024])

    assert result[2024] == items, "取到第 1 页数据就应保留，不能因 total 缺失整页丢弃"
