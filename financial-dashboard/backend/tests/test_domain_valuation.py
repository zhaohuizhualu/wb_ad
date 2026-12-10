"""估值纯计算口径测试。

这些数直接显示在页面上（净资产比、股息率、持股占比、涨跌幅），
口径错了没人会收到异常，只会看到错的数字。因此逐个锁定。
"""
import pytest

from app.domain.valuation import (
    dividend_yield_pct,
    market_cap_in_currency,
    net_cash_ratio,
    ownership_ratio,
    pct_change,
)


class TestPctChange:
    def test_gain(self):
        assert pct_change(110, 100) == pytest.approx(10.0)

    def test_loss(self):
        assert pct_change(80, 100) == pytest.approx(-20.0)

    def test_missing_inputs(self):
        assert pct_change(None, 100) is None
        assert pct_change(100, None) is None

    def test_zero_base_is_undefined(self):
        assert pct_change(100, 0) is None


class TestNetCashRatio:
    def test_normal(self):
        assert net_cash_ratio(150, 100) == pytest.approx(1.5)

    def test_negative_profit_still_meaningful(self):
        # 亏损时比值仍可计算（负值），不应被当作缺失
        assert net_cash_ratio(50, -100) == pytest.approx(-0.5)

    def test_missing(self):
        assert net_cash_ratio(None, 100) is None
        assert net_cash_ratio(100, 0) is None
        assert net_cash_ratio(100, None) is None


class TestDividendYield:
    def test_normal(self):
        assert dividend_yield_pct(2.0, 100.0) == pytest.approx(2.0)

    def test_no_dividend(self):
        assert dividend_yield_pct(None, 100.0) is None
        assert dividend_yield_pct(0, 100.0) is None

    def test_no_price(self):
        assert dividend_yield_pct(2.0, None) is None


class TestMarketCapConversion:
    def test_convert(self):
        assert market_cap_in_currency(1000.0, 7.0) == pytest.approx(7000.0)

    def test_missing_rate(self):
        assert market_cap_in_currency(1000.0, None) is None
        assert market_cap_in_currency(None, 7.0) is None


class TestOwnershipRatio:
    def test_ratio(self):
        # 市值 100 万、股价 100 → 总股本 1 万股；持有 1000 股 → 10%
        assert ownership_ratio(1000, 1_000_000, 100) == pytest.approx(0.1)

    def test_missing(self):
        assert ownership_ratio(0, 1_000_000, 100) is None
        assert ownership_ratio(1000, None, 100) is None
        assert ownership_ratio(1000, 1_000_000, None) is None
