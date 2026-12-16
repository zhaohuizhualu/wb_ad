"""历年分红总额口径测试（见 ADR 0010）。

口径：
- 总额 = 每股派息 × 该记录当年的总股本（TOTAL_SHARES）。
- 每股派息 = 每10股税前派息(PRETAX_BONUS_RMB) / 10。
- 只计「实施分配」，预披露/预案等未落地记录排除。
- 按报告年度 REPORT_DATE 聚合（与股息率一致），同年多次分红相加。
- 单位换算成「亿元」，缺失年份补 0。
"""
import pytest

from app.domain.dividend import (
    aggregate_amount_by_year,
    attach_amount_to_series,
)


def _row(report_date, pretax_bonus, total_shares, progress="实施分配"):
    return {
        "REPORT_DATE": report_date,
        "PRETAX_BONUS_RMB": pretax_bonus,
        "TOTAL_SHARES": total_shares,
        "ASSIGN_PROGRESS": progress,
    }


class TestAggregateAmountByYear:
    def test_per_share_times_that_year_shares(self):
        # 每股 27.673 元 × 12.56 亿股 = 34.77 亿元
        rows = [_row("2024-12-31", "276.73", "1256197800")]
        got = aggregate_amount_by_year(rows)
        assert got[2024] == pytest.approx(27.673 * 1256197800)

    def test_uses_each_record_own_shares(self):
        # 2024 用 12.56 亿股，2025 用 12.50 亿股（回购注销），不能统一用当前股本
        rows = [
            _row("2024-12-31", "276.73", "1256197800"),
            _row("2025-12-31", "300", "1250081601"),
        ]
        got = aggregate_amount_by_year(rows)
        assert got[2024] == pytest.approx(27.673 * 1256197800)
        assert got[2025] == pytest.approx(30.0 * 1250081601)

    def test_excludes_unimplemented_progress(self):
        # 预披露（预案未实施）必须排除，只算真实派出去的钱
        rows = [
            _row("2024-12-31", "276.73", "1256197800", "实施分配"),
            _row("2024-09-30", "999", "1256197800", "预披露"),
            _row("2025-03-31", "888", "1250081601", "董事会预案"),
        ]
        got = aggregate_amount_by_year(rows)
        assert 2024 in got and 2025 not in got
        assert got[2024] == pytest.approx(27.673 * 1256197800)

    def test_same_report_year_sums(self):
        # 中期 + 年报都属同一报告年度，金额相加
        rows = [
            _row("2024-09-30", "238.82", "1256197800"),
            _row("2024-12-31", "276.73", "1256197800"),
        ]
        got = aggregate_amount_by_year(rows)
        assert got[2024] == pytest.approx((23.882 + 27.673) * 1256197800)

    def test_report_year_not_ex_date(self):
        # 年报次年除息，仍归报告年度
        rows = [_row("2023-12-31", "308.76", "1256197800", "实施分配")]
        rows[0]["EX_DIVIDEND_DATE"] = "2024-06-19"
        got = aggregate_amount_by_year(rows)
        assert 2023 in got and 2024 not in got

    def test_missing_shares_or_bonus_skipped(self):
        rows = [
            _row("2022-12-31", "100", None),
            _row("2021-12-31", "100", "0"),
            _row("2020-12-31", None, "1256197800"),
            _row("2019-12-31", "0", "1256197800"),
            {},
        ]
        assert aggregate_amount_by_year(rows) == {}


class TestAttachAmountToSeries:
    def test_converts_to_yi_and_keeps_fields(self):
        series = [
            {"year": 2024, "dividend": 27.673, "year_end_close": 1499.0, "yield_pct": 1.85}
        ]
        amount = {2024: 3.4770e9}
        got = attach_amount_to_series(series, amount)
        assert got[0]["total_amount"] == pytest.approx(34.77, abs=0.01)
        # 原有字段不能被破坏
        assert got[0]["year"] == 2024
        assert got[0]["dividend"] == pytest.approx(27.673)
        assert got[0]["yield_pct"] == pytest.approx(1.85)

    def test_missing_year_filled_zero(self):
        series = [
            {"year": 2022, "dividend": 0, "year_end_close": 1500, "yield_pct": 0},
            {"year": 2023, "dividend": 30, "year_end_close": 1800, "yield_pct": 1.67},
        ]
        got = attach_amount_to_series(series, {2023: 3.7e9})
        assert got[0]["total_amount"] == 0
        assert got[1]["total_amount"] == pytest.approx(37.0, abs=0.01)

    def test_preserves_order_and_does_not_mutate_input(self):
        series = [
            {"year": 2024, "dividend": 1, "year_end_close": 1, "yield_pct": 1},
            {"year": 2022, "dividend": 1, "year_end_close": 1, "yield_pct": 1},
        ]
        snapshot = [dict(s) for s in series]
        got = attach_amount_to_series(series, {2024: 1e8})
        assert [r["year"] for r in got] == [2024, 2022]
        assert series == snapshot  # 入参不被就地修改
