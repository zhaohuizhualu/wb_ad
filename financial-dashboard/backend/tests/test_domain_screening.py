"""筛选口径测试。

阈值判定与均值计算决定了「筛出谁」，错了不会报错、只会多一家或少一家，
因此逐条锁定。
"""
import pytest

from app.domain.screening import average, build_row, matches


class TestAverage:
    def test_ignores_missing(self):
        assert average([10, None, 20]) == pytest.approx(15)

    def test_all_missing(self):
        assert average([None, None]) is None

    def test_empty(self):
        assert average([]) is None


class TestMatches:
    def test_no_threshold_always_passes(self):
        assert matches(None, None, None, None, None, None) is True

    def test_threshold_equal_passes(self):
        assert matches(30, None, None, 30, None, None) is True

    def test_threshold_miss(self):
        assert matches(29.9, None, None, 30, None, None) is False

    def test_missing_value_fails_when_threshold_set(self):
        # 均值为 None（无数据）时视为不满足任何下限，避免把「无数据」当成「达标」
        assert matches(None, None, None, None, 10, None) is False

    def test_multiple_thresholds(self):
        assert matches(50, 20, 5, 40, 15, 0) is True
        assert matches(50, 10, 5, 40, 15, 0) is False


class TestBuildRow:
    def base(self, **overrides):
        params = dict(
            code="600519.SH", name="贵州茅台", currency="CNY",
            years=[2024, 2025], gross_margins=[90.0, 92.0],
            net_margins=[50.0, 52.0], revenue_yoys=[10.0, 12.0],
            gross_margin_min=None, net_margin_min=None, revenue_yoy_min=None,
        )
        params.update(overrides)
        return build_row(**params)

    def test_row_shape(self):
        row = self.base()
        assert row["code"] == "600519.SH"
        assert row["year_range"] == "2024-2025"
        assert row["year_count"] == 2
        assert row["avg_gross_margin"] == pytest.approx(91.0)
        assert row["avg_net_margin"] == pytest.approx(51.0)
        assert row["avg_revenue_yoy"] == pytest.approx(11.0)

    def test_filtered_out_by_threshold(self):
        assert self.base(gross_margin_min=95) is None

    def test_require_margin_skips_empty_rows(self):
        # A 股实时源里存在整行指标缺失的脏数据，必须跳过
        assert self.base(gross_margins=[None], net_margins=[None], require_margin=True) is None

    def test_db_path_keeps_empty_rows_by_default(self):
        # 港股/美股 DB 路径的历史行为：无阈值时不额外过滤
        row = self.base(gross_margins=[None], net_margins=[None])
        assert row is not None
        assert row["avg_gross_margin"] is None
