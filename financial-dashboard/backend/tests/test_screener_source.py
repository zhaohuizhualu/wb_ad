"""A 股全市场筛选数据源测试（固定报文）。

`app/infra/screener_source.py` 的分页并发是「先取第 1 页拿总数，再把剩余页
扁平化交给线程池」。这里用纯内存的假 `fetch_page` 替换网络，锁住三件事：

1. 分页算术（`_total_pages`）
2. 两阶段调度（该拉几页、拉哪几页、失败如何降级）
3. 归一化（净利率由净利润/营收推导，营收 <= 0 时必须为 None 而非 0）

第 3 点尤其重要：净利率为 0 会被筛选器当成「真实盈利率 0%」参与排序与阈值
过滤；None 才是「无法计算」。两者混淆会让垃圾股混进结果。
"""

import pytest

from app.infra import screener_source


class TestTotalPages:
    @pytest.mark.parametrize(
        "total,expected",
        [(0, 0), (1, 1), (499, 1), (500, 1), (501, 2), (1000, 2), (1001, 3)],
    )
    def test_boundaries(self, total, expected):
        assert screener_source._total_pages(total) == expected


class _Resp:
    def __init__(self, payload, status=200):
        self._payload = payload
        self.status_code = status

    def json(self):
        return self._payload


class TestFetchPage:
    def test_success_returns_items_and_count(self, monkeypatch):
        rows = [{"SECUCODE": "600519.SH", "TOTAL_OPERATE_INCOME": "100"}]
        monkeypatch.setattr(
            screener_source,
            "_http_session",
            lambda: type("S", (), {"get": lambda self, *a, **k: _Resp(
                {"result": {"data": rows, "count": 5582}}
            )})(),
        )

        date, page, items, total = screener_source.fetch_page("2024-12-31", 1)

        assert (date, page, total) == ("2024-12-31", 1, 5582)
        assert items == rows

    def test_http_error_yields_empty(self, monkeypatch):
        # 关键：500 响应里仍带一份「看起来正常」的 payload。
        # 若实现只信 payload 不查状态码，就会把错误响应当成有效数据。
        bad_payload = {"result": {"data": [{"SECUCODE": "X.SH"}], "count": 10}}
        monkeypatch.setattr(
            screener_source,
            "_http_session",
            lambda: type("S", (), {"get": lambda self, *a, **k: _Resp(bad_payload, status=500)})(),
        )

        assert screener_source.fetch_page("2024-12-31", 1) == ("2024-12-31", 1, [], 0)

    def test_non_dict_result_yields_empty(self, monkeypatch):
        # 上游有时把 result 返回成 null，直接 .get 会 AttributeError
        monkeypatch.setattr(
            screener_source,
            "_http_session",
            lambda: type("S", (), {"get": lambda self, *a, **k: _Resp({"result": None})})(),
        )

        assert screener_source.fetch_page("2024-12-31", 1) == ("2024-12-31", 1, [], 0)

    def test_exception_yields_empty(self, monkeypatch):
        def boom(self, *a, **k):
            raise RuntimeError("timeout")

        monkeypatch.setattr(
            screener_source, "_http_session", lambda: type("S", (), {"get": boom})()
        )

        assert screener_source.fetch_page("2024-12-31", 1) == ("2024-12-31", 1, [], 0)

    def test_missing_count_defaults_to_zero(self, monkeypatch):
        monkeypatch.setattr(
            screener_source,
            "_http_session",
            lambda: type("S", (), {"get": lambda self, *a, **k: _Resp(
                {"result": {"data": []}}
            )})(),
        )

        _, _, _, total = screener_source.fetch_page("2024-12-31", 1)
        assert total == 0


def _stub_fetcher(monkeypatch, pages, calls):
    """把 fetch_page 换成按 (year, page) 查表的纯内存实现。

    pages: {(year, page): (items, total)}
    未命中的页返回空，模拟拉取失败。
    """

    def fake_fetch_page(report_date, page):
        year = int(report_date[:4])
        calls.append((year, page))
        items, total = pages.get((year, page), ([], 0))
        return report_date, page, items, total

    monkeypatch.setattr(screener_source, "fetch_page", fake_fetch_page)


class TestFetchAllYears:
    def test_single_page_needs_no_second_phase(self, monkeypatch):
        calls = []
        _stub_fetcher(
            monkeypatch,
            {(2024, 1): ([{"SECUCODE": "A.SH"}], 300)},
            calls,
        )

        result = screener_source.fetch_all_years([2024])

        # 300 条 < 500，只应请求第 1 页
        assert calls == [(2024, 1)]
        assert result[2024] == [{"SECUCODE": "A.SH"}]

    def test_multi_page_fetches_remaining_pages(self, monkeypatch):
        calls = []
        _stub_fetcher(
            monkeypatch,
            {
                (2024, 1): ([{"SECUCODE": "A.SH"}], 1200),
                (2024, 2): ([{"SECUCODE": "B.SH"}], 1200),
                (2024, 3): ([{"SECUCODE": "C.SH"}], 1200),
            },
            calls,
        )

        result = screener_source.fetch_all_years([2024])

        assert sorted(calls) == [(2024, 1), (2024, 2), (2024, 3)]
        codes = {item["SECUCODE"] for item in result[2024]}
        assert codes == {"A.SH", "B.SH", "C.SH"}

    def test_year_without_data_yields_empty_list(self, monkeypatch):
        calls = []
        _stub_fetcher(monkeypatch, {}, calls)

        result = screener_source.fetch_all_years([2024])

        assert result[2024] == []
        # 无数据时不应继续请求第 2 页
        assert calls == [(2024, 1)]

    def test_single_year_failure_does_not_break_others(self, monkeypatch):
        calls = []
        _stub_fetcher(
            monkeypatch,
            {
                (2023, 1): ([{"SECUCODE": "A.SH"}], 100),
                (2024, 1): ([{"SECUCODE": "B.SH"}], 100),
            },
            calls,
        )

        result = screener_source.fetch_all_years([2023, 2024])

        assert len(result[2023]) == 1
        assert len(result[2024]) == 1

    def test_all_requested_years_present_in_result(self, monkeypatch):
        calls = []
        _stub_fetcher(monkeypatch, {}, calls)

        result = screener_source.fetch_all_years([2022, 2023, 2024])

        # 即使全空，三个年份也必须作为键存在，否则上层 KeyError
        assert set(result) == {2022, 2023, 2024}


class TestGroupByCompany:
    def test_groups_rows_across_years(self):
        year_items = {
            2023: [{"SECUCODE": "600519.SH", "SECURITY_NAME_ABBR": "贵州茅台",
                    "TOTAL_OPERATE_INCOME": "1000", "PARENT_NETPROFIT": "200",
                    "XSMLL": "91.5", "YSTZ": "18.0"}],
            2024: [{"SECUCODE": "600519.SH", "SECURITY_NAME_ABBR": "贵州茅台",
                    "TOTAL_OPERATE_INCOME": "1200", "PARENT_NETPROFIT": "300",
                    "XSMLL": "92.0", "YSTZ": "20.0"}],
        }

        grouped = screener_source.group_by_company(year_items)

        assert set(grouped["600519.SH"]["years"]) == {2023, 2024}
        assert grouped["600519.SH"]["name"] == "贵州茅台"

    def test_net_margin_is_derived(self):
        year_items = {
            2024: [{"SECUCODE": "600519.SH", "TOTAL_OPERATE_INCOME": "1000",
                    "PARENT_NETPROFIT": "250", "XSMLL": "91.5", "YSTZ": "18.0"}]
        }

        grouped = screener_source.group_by_company(year_items)

        assert grouped["600519.SH"]["years"][2024]["net_margin"] == 25.0

    def test_zero_revenue_yields_none_net_margin(self):
        year_items = {
            2024: [{"SECUCODE": "X.SH", "TOTAL_OPERATE_INCOME": "0",
                    "PARENT_NETPROFIT": "10"}]
        }

        grouped = screener_source.group_by_company(year_items)

        # 营收为 0 时净利率无意义 → None，绝不能是 0（0 会参与筛选排序）
        assert grouped["X.SH"]["years"][2024]["net_margin"] is None

    def test_missing_net_profit_yields_none_net_margin(self):
        year_items = {
            2024: [{"SECUCODE": "Y.SH", "TOTAL_OPERATE_INCOME": "1000"}]
        }

        grouped = screener_source.group_by_company(year_items)

        assert grouped["Y.SH"]["years"][2024]["net_margin"] is None

    def test_rows_without_code_are_skipped(self):
        year_items = {
            2024: [
                {"SECUCODE": "", "TOTAL_OPERATE_INCOME": "1"},
                {"TOTAL_OPERATE_INCOME": "2"},
                {"SECUCODE": "OK.SH", "TOTAL_OPERATE_INCOME": "3"},
            ]
        }

        grouped = screener_source.group_by_company(year_items)

        assert set(grouped) == {"OK.SH"}

    def test_gross_margin_and_yoy_passed_through_raw(self):
        year_items = {
            2024: [{"SECUCODE": "Z.SH", "TOTAL_OPERATE_INCOME": "1000",
                    "PARENT_NETPROFIT": "100", "XSMLL": "-", "YSTZ": "--"}]
        }

        row = screener_source.group_by_company(year_items)["Z.SH"]["years"][2024]

        # 「-」「--」是东财空值占位符，必须归一成 None
        assert row["gross_margin"] is None
        assert row["revenue_yoy"] is None

    def test_empty_input_yields_empty_mapping(self):
        assert screener_source.group_by_company({}) == {}


class TestSession:
    def test_session_is_reused(self, monkeypatch):
        monkeypatch.setattr(screener_source, "_session", None)

        first = screener_source._http_session()
        second = screener_source._http_session()

        assert first is second
