"""历年股息率接口契约（HTTP 层）。

外部抓取全部打桩，验证：年份范围跟随年度财务数据、分红/年末价聚合映射、
缺分红补 0、港美股不支持标记、无效参数处理。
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
def hk_company(db_session):
    from app.models.models import Company

    record = Company(code="09992.HK", name="泡泡玛特", exchange="港股", currency="HKD")
    db_session.add(record)
    db_session.commit()
    return record


@pytest.fixture
def annual_years(db_session, company):
    """年度财务年份：2022/2023/2024（故意乱序写入，接口应按旧→新返回）。"""
    from app.models.models import CoreMetric

    for year in (2024, 2022, 2023):
        db_session.add(
            CoreMetric(company_id=company.id, report_year=year, report_type="annual",
                       revenue=100.0)
        )
    db_session.commit()
    return [2022, 2023, 2024]


@pytest.fixture
def stub_fetches(monkeypatch):
    from app.services import dividend_history as service

    # 原始分红记录：2023 年报(次年除息) + 2024 中期+年报，2022 无分红。
    # 加 TOTAL_SHARES / ASSIGN_PROGRESS 供分红总额口径使用。
    rows = [
        {"REPORT_DATE": "2023-12-31", "PRETAX_BONUS_RMB": "308.76", "EX_DIVIDEND_DATE": "2024-06-19", "TOTAL_SHARES": "1256197800", "ASSIGN_PROGRESS": "实施分配"},
        {"REPORT_DATE": "2024-09-30", "PRETAX_BONUS_RMB": "238.82", "EX_DIVIDEND_DATE": "2024-12-20", "TOTAL_SHARES": "1256197800", "ASSIGN_PROGRESS": "实施分配"},
        {"REPORT_DATE": "2024-12-31", "PRETAX_BONUS_RMB": "276.73", "EX_DIVIDEND_DATE": "2025-06-26", "TOTAL_SHARES": "1256197800", "ASSIGN_PROGRESS": "实施分配"},
    ]
    monkeypatch.setattr(service.market_data, "fetch_dividend_records", lambda code: rows)
    prices = {2022: 1500.0, 2023: 1800.0, 2024: 1600.0}
    # 打桩最底层的 kline 抓取（返回 (price, date)），覆盖 secid 转换与解包路径。
    # adjust 参数是复权口径（股息率传 raw），桩不关心但需兼容签名。
    monkeypatch.setattr(
        service.kline, "get_year_end_closes",
        lambda secid, years, adjust="raw": {y: prices.get(y) for y in years},
    )


def test_series_shape(client, company, annual_years, stub_fetches):
    body = client.get(
        "/api/dividend-yield-history", params={"code": "600519.SH"}
    ).json()

    assert body["code"] == "600519.SH"
    assert body["supported"] is True
    series = body["series"]
    assert [r["year"] for r in series] == [2022, 2023, 2024]

    by_year = {r["year"]: r for r in series}
    # 2022 无分红 -> 0
    assert by_year[2022]["dividend"] == 0
    assert by_year[2022]["yield_pct"] == 0
    # 2023 年报 30.876 / 1800
    assert by_year[2023]["dividend"] == pytest.approx(30.876)
    assert by_year[2023]["yield_pct"] == pytest.approx(1.72)
    # 2024 中期+年报 = 51.555 / 1600
    assert by_year[2024]["dividend"] == pytest.approx(51.555)
    assert by_year[2024]["yield_pct"] == pytest.approx(3.22)


def test_total_amount_in_series(client, company, annual_years, stub_fetches):
    """每张 series 项带 total_amount（亿元）；预披露记录被排除。"""
    body = client.get(
        "/api/dividend-yield-history", params={"code": "600519.SH"}
    ).json()
    by_year = {r["year"]: r for r in body["series"]}

    # 2022 无分红 -> 总额 0
    assert by_year[2022]["total_amount"] == 0
    # 2023: 30.876 × 12.561978 亿股 ≈ 38.79 亿
    assert by_year[2023]["total_amount"] == pytest.approx(
        round(30.876 * 1256197800 / 1e8, 2)
    )
    # 2024: 51.555 × 12.561978 亿股 ≈ 64.76 亿
    expected_2024 = round(51.555 * 1256197800 / 1e8, 2)
    assert by_year[2024]["total_amount"] == pytest.approx(expected_2024)


def test_pre_disclosure_excluded_from_total(client, company, annual_years, monkeypatch):
    """总额只计「实施分配」，预披露预案不撑爆金额。"""
    from app.services import dividend_history as service

    rows = [
        {"REPORT_DATE": "2024-12-31", "PRETAX_BONUS_RMB": "276.73",
         "TOTAL_SHARES": "1256197800", "ASSIGN_PROGRESS": "实施分配"},
        {"REPORT_DATE": "2024-06-30", "PRETAX_BONUS_RMB": "9999",
         "TOTAL_SHARES": "1256197800", "ASSIGN_PROGRESS": "预披露"},
    ]
    monkeypatch.setattr(service.market_data, "fetch_dividend_records", lambda code: rows)
    monkeypatch.setattr(
        service.kline, "get_year_end_closes",
        lambda secid, years, adjust="raw": {y: 1600.0 for y in years},
    )
    body = client.get(
        "/api/dividend-yield-history", params={"code": "600519.SH"}
    ).json()
    by_year = {r["year"]: r for r in body["series"]}
    # 只有实施分配那笔，预案 9999 被排除
    assert by_year[2024]["total_amount"] == pytest.approx(
        round(27.673 * 1256197800 / 1e8, 2)
    )


def test_no_annual_data_returns_empty_series(client, company, stub_fetches):
    body = client.get(
        "/api/dividend-yield-history", params={"code": "600519.SH"}
    ).json()
    assert body["series"] == []
    assert body["supported"] is True


def test_hk_market_not_supported(client, hk_company):
    body = client.get(
        "/api/dividend-yield-history", params={"code": "09992.HK"}
    ).json()
    assert body["supported"] is False
    assert body["series"] == []


def test_unknown_company(client):
    body = client.get(
        "/api/dividend-yield-history", params={"code": "999999.SH"}
    ).json()
    assert body["supported"] is False
    assert body["series"] == []


def test_missing_code_is_422(client):
    assert client.get("/api/dividend-yield-history").status_code == 422
