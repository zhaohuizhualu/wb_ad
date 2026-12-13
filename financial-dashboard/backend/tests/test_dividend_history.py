"""历年股息率口径测试。

口径（见 ADR 0009）：
- 分红按「报告年度 REPORT_DATE」聚合，不是除息年；每股派息 = 每10股税前派息 / 10。
- 一年的多次分红（中期 + 年报）要相加。
- 股息率 = 当年每股派息 / 当年年末收盘价 × 100。
- 年份范围由调用方（前端年度财务年份）给定；缺分红的年份补 0。
- 无年末价但有分红的年份：股息率无法计算，记 None，不能当成 0（0 表示"没分红"）。
"""
import pytest

from app.domain.dividend import (
    aggregate_dividend_by_year,
    build_yield_series,
)


def _row(report_date, pretax_bonus, ex_date=None):
    return {
        "REPORT_DATE": report_date,
        "PRETAX_BONUS_RMB": pretax_bonus,
        "EX_DIVIDEND_DATE": ex_date or report_date,
    }


class TestAggregateByReportYear:
    def test_divide_by_ten(self):
        rows = [_row("2024-12-31", "276.73")]
        got = aggregate_dividend_by_year(rows)
        assert got[2024] == pytest.approx(27.673)

    def test_same_report_year_sums(self):
        # 茅台 2024：中期(2024-09-30) + 年报(2024-12-31) 都属 2024 年度
        rows = [
            _row("2024-09-30", "238.82", "2024-12-20"),
            _row("2024-12-31", "276.73", "2025-06-26"),
        ]
        got = aggregate_dividend_by_year(rows)
        assert got[2024] == pytest.approx(51.555)

    def test_ex_date_year_is_ignored(self):
        # 年报除息日在次年，仍归报告年度——防止按除息年错配
        rows = [_row("2023-12-31", "308.76", "2024-06-19")]
        got = aggregate_dividend_by_year(rows)
        assert 2023 in got and 2024 not in got

    def test_missing_or_zero_bonus_skipped(self):
        rows = [
            _row("2022-12-31", None),
            _row("2021-12-31", "0"),
            _row("bad-date", "100"),
            {},
        ]
        got = aggregate_dividend_by_year(rows)
        assert got == {}

    def test_string_numbers(self):
        rows = [_row("2020-12-31", "216.75")]
        assert aggregate_dividend_by_year(rows)[2020] == pytest.approx(21.675)


class TestBuildYieldSeries:
    def test_yield_uses_year_end_price(self):
        by_year = {2023: 30.88}
        prices = {2023: 1800.0}
        got = build_yield_series([2022, 2023], by_year, prices)
        assert got[0]["year"] == 2022
        assert got[0]["dividend"] == 0
        assert got[0]["yield_pct"] == 0
        assert got[1]["dividend"] == pytest.approx(30.88)
        assert got[1]["year_end_close"] == 1800.0
        assert got[1]["yield_pct"] == pytest.approx(1.72)

    def test_missing_years_filled_with_zero(self):
        got = build_yield_series([2020, 2021, 2022], {}, {})
        assert [r["year"] for r in got] == [2020, 2021, 2022]
        assert all(r["dividend"] == 0 and r["yield_pct"] == 0 for r in got)

    def test_dividend_without_price_is_none_not_zero(self):
        # 有分红但没年末价：不能标 0（0 表示没分红），应留 None
        got = build_yield_series([2024], {2024: 51.55}, {})
        assert got[0]["dividend"] == pytest.approx(51.55)
        assert got[0]["yield_pct"] is None
        assert got[0]["year_end_close"] is None

    def test_zero_price_is_none(self):
        got = build_yield_series([2024], {2024: 10.0}, {2024: 0})
        assert got[0]["yield_pct"] is None

    def test_rounding(self):
        by_year = {2024: 27.673}
        prices = {2024: 1499.0}
        got = build_yield_series([2024], by_year, prices)
        assert got[0]["yield_pct"] == round(27.673 / 1499.0 * 100, 2)

    def test_years_preserve_order(self):
        got = build_yield_series([2024, 2022, 2023], {}, {})
        assert [r["year"] for r in got] == [2024, 2022, 2023]
