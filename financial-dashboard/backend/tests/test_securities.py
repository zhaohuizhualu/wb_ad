"""证券代码领域规则的契约测试。

这些函数是纯函数（输入字符串 -> 输出），散落在 portfolio / companies / valuation
三个 API 模块中且存在重复实现。重构将把它们收敛到 app/domain/securities.py。
本测试锁定其行为契约，确保重构前后输出完全一致。
"""
import pytest

from app.domain.securities import (
    normalize_code,
    detect_market,
    detect_currency,
    to_secid,
    to_tencent_symbol,
)


class TestNormalizeCode:
    @pytest.mark.parametrize(
        "raw,expected",
        [
            ("600519", "600519.SH"),      # 沪市
            ("000001", "000001.SZ"),      # 深市
            ("300750", "300750.SZ"),      # 创业板
            ("688981", "688981.SH"),      # 科创板
            ("430047", "430047.BJ"),      # 北交所
            ("09992", "09992.HK"),        # 港股（0 开头）
            ("AAPL", "AAPL.O"),           # 美股纯字母
            ("600519.SH", "600519.SH"),   # 已带后缀原样返回
            ("aapl.o", "AAPL.O"),         # 大小写归一
            ("  600519  ", "600519.SH"),  # 去空白
        ],
    )
    def test_normalize(self, raw, expected):
        assert normalize_code(raw) == expected


class TestDetectMarket:
    @pytest.mark.parametrize(
        "code,expected",
        [
            ("600519.SH", "A股"),
            ("000001.SZ", "A股"),
            ("430047.BJ", "A股"),
            ("09992.HK", "港股"),
            ("AAPL.O", "美股"),
            ("TSLA.N", "美股"),
        ],
    )
    def test_market(self, code, expected):
        assert detect_market(code) == expected


class TestDetectCurrency:
    @pytest.mark.parametrize(
        "code,expected",
        [
            ("600519.SH", "CNY"),
            ("09992.HK", "HKD"),
            ("AAPL.O", "USD"),
        ],
    )
    def test_currency(self, code, expected):
        assert detect_currency(code) == expected


class TestToSecid:
    @pytest.mark.parametrize(
        "code,expected",
        [
            ("600519.SH", "1.600519"),
            ("000001.SZ", "0.000001"),
            ("430047.BJ", "0.430047"),
            ("09992.HK", "116.09992"),
            ("AAPL.O", "105.AAPL"),
            ("TSLA.N", "106.TSLA"),
        ],
    )
    def test_secid(self, code, expected):
        assert to_secid(code) == expected


class TestToTencentSymbol:
    @pytest.mark.parametrize(
        "code,expected",
        [
            ("600519.SH", "sh600519"),
            ("000001.SZ", "sz000001"),
            ("430047.BJ", "sz430047"),
            ("09992.HK", "hk09992"),
            ("AAPL.O", "usAAPL"),
        ],
    )
    def test_symbol(self, code, expected):
        assert to_tencent_symbol(code) == expected
