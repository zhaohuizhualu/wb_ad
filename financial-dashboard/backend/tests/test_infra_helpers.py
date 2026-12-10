"""infra 层纯助手函数契约测试。

原先这些函数散在 api/valuation.py（上帝模块）里，拆分后归位到 infra。
这里锁定它们的输入输出行为；证券代码规则的测试见 test_securities.py。
"""
import pytest

from app.infra.common import num
from app.infra.kline import _secid_to_tencent, tencent_realtime_quote  # noqa: F401


class TestNum:
    def test_none(self):
        assert num(None) is None

    def test_float(self):
        assert num("3.14") == 3.14
        assert num(2) == 2.0

    def test_invalid_returns_none(self):
        # 上游用 "" / "--" 表示缺失，统一归一为 None 而不是抛错
        assert num("abc") is None
        assert num("--") is None
        assert num("") is None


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
    def test_stock(self, secid, expected):
        assert _secid_to_tencent(secid) == expected

    @pytest.mark.parametrize(
        "secid,expected",
        [("1.000300", "sh000300"), ("100.SPX", "usINX"), ("100.NDX", "usNDX")],
    )
    def test_index(self, secid, expected):
        assert _secid_to_tencent(secid) == expected

    def test_unknown_market(self):
        assert _secid_to_tencent("999.ABC") is None
