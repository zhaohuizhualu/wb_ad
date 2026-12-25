"""K 线复权口径测试（ADR 0009 补充）。

锁定的不变量：
- get_year_end_close 默认不复权（真实成交价）。股息率分母用前复权价会把
  大额分红的早年价格算成负数（茅台 2015 前复权 -79 元）。
- fetch_index_kline 默认前复权（YTD 等收益率场景的既有行为，不能变）。
- adjust 参数必须传导到两个数据源（东财 fqt / 腾讯复权位）。

纯参数传递验证，不发真实请求：拦截 requests.get 断言请求参数。
"""
import pytest

from app.infra import kline


def _capture(monkeypatch, response_body):
    """拦截 requests.get，记录 (url, params)，返回预设响应。"""
    calls = []

    class _Resp:
        @staticmethod
        def json():
            return response_body

    def fake_get(url, params=None, **kwargs):
        calls.append((url, params))
        return _Resp()

    monkeypatch.setattr(kline.requests, "get", fake_get)
    return calls


class TestYearEndCloseDefault:
    def test_default_is_unadjusted(self, monkeypatch):
        """默认必须不复权：东财 fqt=0。"""
        calls = _capture(
            monkeypatch,
            {"data": {"klines": ["2024-12-31,1524.00"]}},
        )
        price, date = kline.get_year_end_close("1.600519", 2024)
        assert (price, date) == (1524.00, "2024-12-31")
        _, params = calls[0]
        assert params["fqt"] == 0

    def test_explicit_qfq_still_supported(self, monkeypatch):
        """显式传 qfq 时仍走前复权（其他调用方的既有行为）。"""
        calls = _capture(
            monkeypatch,
            {"data": {"klines": ["2024-12-31,1444.42"]}},
        )
        kline.get_year_end_close("1.600519", 2024, adjust="qfq")
        _, params = calls[0]
        assert params["fqt"] == 1


class TestFetchIndexKlineDefault:
    def test_default_is_qfq(self, monkeypatch):
        """fetch_index_kline 默认前复权：YTD 等现有调用不受影响。"""
        calls = _capture(
            monkeypatch,
            {"data": {"klines": ["2024-12-31,1444.42"]}},
        )
        assert kline.fetch_index_kline("1.600519", "20240101", "20241231")
        _, params = calls[0]
        assert params["fqt"] == 1

    def test_raw_propagates(self, monkeypatch):
        calls = _capture(
            monkeypatch,
            {"data": {"klines": ["2024-12-31,1524.00"]}},
        )
        kline.fetch_index_kline("1.600519", "20240101", "20241231", adjust="raw")
        _, params = calls[0]
        assert params["fqt"] == 0


class TestTencentFallbackAdjust:
    def test_raw_uses_empty_fq_param(self, monkeypatch):
        """腾讯兜底：raw 时复权位必须为空（空=不复权，qfq=前复权）。"""
        calls = _capture(
            monkeypatch,
            {"data": {"sh600519": {"day": [["2024-12-31", "1525.4", "1524.0"]]}}},
        )
        rows = kline._tencent_kline("1.600519", "20241201", "20241231", adjust="raw")
        assert rows[-1]["close"] == 1524.0
        url, params = calls[0]
        assert "fqkline" in url
        assert params["param"].endswith(",")

    def test_raw_does_not_fallback_to_qfqday(self, monkeypatch):
        """不复权模式下腾讯若只返回 qfqday，不得静默当不复权价使用。"""
        _capture(
            monkeypatch,
            {"data": {"sh600519": {"qfqday": [["2024-12-31", "1445.0", "1444.4"]]}}},
        )
        assert kline._tencent_kline("1.600519", "20241201", "20241231", adjust="raw") == []

    def test_default_qfq_kept(self, monkeypatch):
        calls = _capture(
            monkeypatch,
            {"data": {"sh600519": {"qfqday": [["2024-12-31", "1445.0", "1444.4"]]}}},
        )
        kline._tencent_kline("1.600519", "20241201", "20241231")
        _, params = calls[0]
        assert params["param"].endswith(",qfq")


class TestDividendServicePassesThrough:
    def test_service_requests_raw_price(self, db_session, monkeypatch):
        """股息率编排层必须向 kline 请求不复权价（防止有人改回默认调用）。"""
        from app.services import dividend_history as service_module

        captured = {}
        monkeypatch.setattr(
            service_module.kline, "get_year_end_close",
            lambda secid, year, adjust="qfq": (
                captured.update(adjust=adjust) or (1524.0, "date")
            ),
        )
        service_module.year_end_close("600519.SH", 2024)
        assert captured["adjust"] == "raw"
