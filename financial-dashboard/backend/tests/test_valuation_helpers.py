"""valuation 模块纯助手函数契约测试。

`_tencent_symbol` / `get_quote_currency` 已改为委托 domain.securities，
`_num` / `_secid_to_tencent` 为模块内纯函数。此处锁定行为，作为后续拆分
valuation.py 上帝模块的安全网。
"""
import pytest

from app.api import valuation


class TestTencentSymbolDelegation:
    @pytest.mark.parametrize(
        "code,expected",
        [
            ("600519.SH", "sh600519"),
            ("000001.SZ", "sz000001"),
            ("09992.HK", "hk09992"),
            ("AAPL.O", "usAAPL"),
        ],
    )
    def test_tencent_symbol(self, code, expected):
        assert valuation._tencent_symbol(code) == expected


class TestQuoteCurrencyDelegation:
    @pytest.mark.parametrize(
        "code,expected",
        [("600519.SH", "CNY"), ("09992.HK", "HKD"), ("AAPL.O", "USD")],
    )
    def test_quote_currency(self, code, expected):
        assert valuation.get_quote_currency(code) == expected


class TestNum:
    def test_none(self):
        assert valuation._num(None) is None

    def test_float(self):
        assert valuation._num("3.14") == 3.14
        assert valuation._num(2) == 2.0

    def test_invalid_returns_none(self):
        # 无法转换时返回 None（保持原实现的容错语义）
        assert valuation._num("abc") is None


class TestSecidToTencent:
    @pytest.mark.parametrize(
        "secid,expected",
        [
            ("1.600519", "sh600519"),
            ("0.000001", "sz000001"),
            ("116.09992", "hk09992"),
            ("105.AAPL", "usAAPL"),
        ],
    )
    def test_secid_to_tencent(self, secid, expected):
        assert valuation._secid_to_tencent(secid) == expected
