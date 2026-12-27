"""条件筛选：指标聚合、条件匹配与扩展阈值契约。

筛选从「毛利率/净利率/营收同比」三项扩展为 8 项可组合条件后，
最容易出错的是三处：均值口径、缺失值判定、A股/本地库两条路径取数不一致。
这里逐条锁定。
"""
import pytest

from app.domain.screening import (
    aggregate,
    build_row_from_metrics,
    latest_value,
    matches_conditions,
)
from app.infra import screener_source


class TestAggregate:
    def test_averages_each_metric_across_years(self):
        years = {
            2024: {"gross_margin": 40.0, "roe": 12.0},
            2025: {"gross_margin": 50.0, "roe": 18.0},
        }
        out = aggregate(years)
        assert out["gross_margin"] == pytest.approx(45.0)
        assert out["roe"] == pytest.approx(15.0)

    def test_missing_years_ignored_in_average(self):
        years = {
            2024: {"roe": 10.0},
            2025: {"roe": None},
            2026: {"roe": 20.0},
        }
        assert aggregate(years)["roe"] == pytest.approx(15.0)

    def test_dividend_yield_uses_latest_non_null_value_not_average(self):
        years = {
            2023: {"dividend_yield": 1.0},
            2024: {"dividend_yield": 2.0},
            2025: {"dividend_yield": 4.0},
        }
        # 股息率是「最新快照」而不是历年均值，取区间内最新年份
        assert aggregate(years)["dividend_yield"] == 4.0

    def test_dividend_yield_skips_trailing_missing_year(self):
        years = {
            2024: {"dividend_yield": 2.0},
            2025: {"dividend_yield": None},
        }
        assert aggregate(years)["dividend_yield"] == 2.0

    def test_empty_years_yields_empty_metrics(self):
        assert aggregate({}) == {}


class TestLatestValue:
    def test_picks_last_non_null_in_year_order(self):
        years = {2025: {"x": 3.0}, 2023: {"x": 1.0}, 2024: {"x": None}}
        assert latest_value(years, "x") == 3.0

    def test_all_none_returns_none(self):
        assert latest_value({2024: {"x": None}}, "x") is None

    def test_missing_key_returns_none(self):
        assert latest_value({2024: {}}, "x") is None


class TestMatchesConditions:
    def test_empty_thresholds_pass(self):
        assert matches_conditions({}, {}) is True

    def test_none_threshold_is_ignored(self):
        assert matches_conditions({"roe": 5.0}, {"roe": None}) is True

    def test_metric_at_threshold_passes(self):
        assert matches_conditions({"roe": 15.0}, {"roe": 15.0}) is True

    def test_metric_below_threshold_fails(self):
        assert matches_conditions({"roe": 14.9}, {"roe": 15.0}) is False

    def test_missing_metric_fails_when_threshold_set(self):
        # 无数据不能被当成「达标」
        assert matches_conditions({}, {"roe": 15.0}) is False

    def test_none_metric_fails_when_threshold_set(self):
        assert matches_conditions({"roe": None}, {"roe": 15.0}) is False

    def test_combines_multiple_thresholds(self):
        metrics = {"gross_margin": 40.0, "roe": 18.0}
        assert matches_conditions(metrics, {"gross_margin": 30.0, "roe": 15.0}) is True
        assert matches_conditions(metrics, {"gross_margin": 30.0, "roe": 20.0}) is False


class TestBuildRowFromMetrics:
    def base(self, **overrides):
        params = dict(
            code="600519.SH", name="贵州茅台", currency="CNY",
            years=[2024, 2025],
            metrics={"gross_margin": 91.234, "net_margin": 51.0, "roe": 30.0,
                     "eps": 50.0, "ocf_per_share": 45.0, "dividend_yield": 3.0},
            thresholds={},
        )
        params.update(overrides)
        return build_row_from_metrics(**params)

    def test_rounds_metrics_to_two_decimals(self):
        row = self.base()
        assert row["metrics"]["gross_margin"] == 91.23
        assert row["avg_gross_margin"] == 91.23

    def test_keeps_legacy_avg_fields(self):
        row = self.base()
        assert row["avg_net_margin"] == 51.0
        assert row["avg_revenue_yoy"] is None
        assert row["year_range"] == "2024-2025"
        assert row["year_count"] == 2

    def test_filtered_out_by_new_threshold(self):
        assert self.base(thresholds={"roe": 40.0}) is None

    def test_passes_by_new_threshold(self):
        row = self.base(thresholds={"roe": 30.0, "eps": 10.0})
        assert row is not None

    def test_require_margin_still_drops_rows_without_margins(self):
        assert self.base(
            metrics={"gross_margin": None, "net_margin": None}, require_margin=True
        ) is None

    def test_missing_optional_metric_stays_none_in_row(self):
        row = self.base(metrics={"gross_margin": 40.0, "net_margin": 10.0})
        assert row["metrics"]["roe"] is None


class TestAShareSourceFields:
    def test_group_by_company_extracts_new_condition_fields(self):
        year_items = {
            2025: [{
                "SECUCODE": "600519.SH", "SECURITY_NAME_ABBR": "贵州茅台",
                "TOTAL_OPERATE_INCOME": "1000", "PARENT_NETPROFIT": "250",
                "XSMLL": "91.5", "YSTZ": "18.0", "SJLTZ": "22.5",
                "WEIGHTAVG_ROE": "33.2", "BASIC_EPS": "60.5",
                "MGJYXJJE": "55.3", "ZXGXL": "2.4",
            }]
        }
        row = screener_source.group_by_company(year_items)["600519.SH"]["years"][2025]
        assert row["net_profit_yoy"] == 22.5
        assert row["roe"] == 33.2
        assert row["eps"] == 60.5
        assert row["ocf_per_share"] == 55.3
        assert row["dividend_yield"] == 2.4

    def test_dash_placeholders_become_none(self):
        year_items = {
            2025: [{"SECUCODE": "X.SH", "SECURITY_NAME_ABBR": "某公司",
                    "WEIGHTAVG_ROE": "-", "BASIC_EPS": "--",
                    "MGJYXJJE": "", "ZXGXL": "--", "SJLTZ": "-"}]
        }
        row = screener_source.group_by_company(year_items)["X.SH"]["years"][2025]
        for key in ("roe", "eps", "ocf_per_share", "dividend_yield", "net_profit_yoy"):
            assert row[key] is None


def _seed_local(db_session):
    """港股/美股本地路径：CoreMetric + CompanyMetricValue 两表合起来才是完整指标。"""
    from app.models.models import Company, CompanyMetricValue, CoreMetric

    company = Company(code="AAPL.O", name="苹果", exchange="美股", currency="USD")
    db_session.add(company)
    db_session.commit()
    db_session.refresh(company)
    for year, gm, nm, yoy, npy in ((2024, 45.0, 25.0, 8.0, 12.0), (2025, 47.0, 27.0, 10.0, 14.0)):
        db_session.add(CoreMetric(
            company_id=company.id, report_year=year, report_type="annual",
            gross_margin=gm, net_margin=nm, revenue_yoy=yoy, net_profit_yoy=npy,
        ))
    for year, roe, eps, ocf, dy in ((2024, 20.0, 2.0, 1.5, 2.0), (2025, 30.0, 2.4, 1.9, 3.5)):
        for key, val in (("roe", roe), ("eps_basic", eps),
                         ("ocf_per_share", ocf), ("dividend_yield", dy)):
            db_session.add(CompanyMetricValue(
                company_id=company.id, metric_key=key, report_year=year,
                value=val, unit="percent", source="test",
            ))
    db_session.commit()
    return company


class TestLocalPathNewConditions:
    def test_response_carries_aggregated_metrics(self, client, db_session):
        _seed_local(db_session)
        body = client.get("/api/screener", params={
            "market": "美股", "start_year": 2024, "end_year": 2025,
        }).json()
        assert body["success"] is True and body["total"] == 1
        metrics = body["results"][0]["metrics"]
        assert metrics["roe"] == pytest.approx(25.0)
        assert metrics["eps"] == pytest.approx(2.2)
        assert metrics["ocf_per_share"] == pytest.approx(1.7)
        assert metrics["net_profit_yoy"] == pytest.approx(13.0)
        # 股息率取最新一年的 3.5，而非均值 2.75
        assert metrics["dividend_yield"] == pytest.approx(3.5)

    def test_roe_threshold_filters(self, client, db_session):
        _seed_local(db_session)
        params = {"market": "美股", "start_year": 2024, "end_year": 2025}
        assert client.get("/api/screener", params={**params, "roe_min": 25}).json()["total"] == 1
        assert client.get("/api/screener", params={**params, "roe_min": 25.1}).json()["total"] == 0

    def test_dividend_yield_threshold_uses_latest(self, client, db_session):
        _seed_local(db_session)
        params = {"market": "美股", "start_year": 2024, "end_year": 2025}
        assert client.get("/api/screener", params={**params, "dividend_yield_min": 3.5}).json()["total"] == 1
        assert client.get("/api/screener", params={**params, "dividend_yield_min": 3.6}).json()["total"] == 0

    @pytest.mark.parametrize("param,value", [
        ("net_profit_yoy_min", 13.0),
        ("eps_min", 2.2),
        ("ocf_per_share_min", 1.7),
    ])
    def test_other_new_thresholds_pass_at_boundary(self, client, db_session, param, value):
        _seed_local(db_session)
        body = client.get("/api/screener", params={
            "market": "美股", "start_year": 2024, "end_year": 2025, param: value,
        }).json()
        assert body["total"] == 1

    def test_missing_metric_values_fail_when_threshold_set(self, client, db_session):
        from app.models.models import Company, CoreMetric

        company = Company(code="MSFT.O", name="微软", exchange="美股", currency="USD")
        db_session.add(company)
        db_session.commit()
        db_session.add(CoreMetric(
            company_id=company.id, report_year=2025, report_type="annual",
            gross_margin=70.0, net_margin=35.0, revenue_yoy=15.0,
        ))
        db_session.commit()
        body = client.get("/api/screener", params={
            "market": "美股", "start_year": 2025, "end_year": 2025, "roe_min": 1,
        }).json()
        assert body["total"] == 0


class TestASharePathNewConditions:
    def _stub(self, monkeypatch):
        year_items = {
            2024: [
                {"SECUCODE": "600519.SH", "SECURITY_NAME_ABBR": "贵州茅台",
                 "TOTAL_OPERATE_INCOME": "1000", "PARENT_NETPROFIT": "500",
                 "XSMLL": "91.0", "YSTZ": "15.0", "SJLTZ": "18.0",
                 "WEIGHTAVG_ROE": "32.0", "BASIC_EPS": "55.0",
                 "MGJYXJJE": "48.0", "ZXGXL": "2.1"},
                {"SECUCODE": "000001.SZ", "SECURITY_NAME_ABBR": "平安银行",
                 "TOTAL_OPERATE_INCOME": "2000", "PARENT_NETPROFIT": "300",
                 "XSMLL": "0.0", "YSTZ": "-2.0", "SJLTZ": "1.0",
                 "WEIGHTAVG_ROE": "10.0", "BASIC_EPS": "1.5",
                 "MGJYXJJE": "2.0", "ZXGXL": "5.0"},
            ],
        }
        monkeypatch.setattr(screener_source, "fetch_all_years", lambda years: year_items)

    def test_roe_threshold_filters_a_share(self, client, monkeypatch):
        self._stub(monkeypatch)
        body = client.get("/api/screener", params={
            "market": "A股", "start_year": 2024, "end_year": 2024, "roe_min": 15,
        }).json()
        assert body["success"] is True
        assert [r["name"] for r in body["results"]] == ["贵州茅台"]
        assert body["results"][0]["metrics"]["roe"] == 32.0

    def test_dividend_yield_threshold_filters_a_share(self, client, monkeypatch):
        self._stub(monkeypatch)
        body = client.get("/api/screener", params={
            "market": "A股", "start_year": 2024, "end_year": 2024, "dividend_yield_min": 4,
        }).json()
        assert [r["name"] for r in body["results"]] == ["平安银行"]

    def test_ocf_per_share_threshold_filters_a_share(self, client, monkeypatch):
        self._stub(monkeypatch)
        body = client.get("/api/screener", params={
            "market": "A股", "start_year": 2024, "end_year": 2024, "ocf_per_share_min": 10,
        }).json()
        assert [r["name"] for r in body["results"]] == ["贵州茅台"]

    def test_metrics_include_new_fields_in_a_share_row(self, client, monkeypatch):
        self._stub(monkeypatch)
        body = client.get("/api/screener", params={
            "market": "A股", "start_year": 2024, "end_year": 2024,
        }).json()
        row = next(r for r in body["results"] if r["code"] == "600519.SH")
        assert row["metrics"]["eps"] == 55.0
        assert row["metrics"]["net_profit_yoy"] == 18.0
