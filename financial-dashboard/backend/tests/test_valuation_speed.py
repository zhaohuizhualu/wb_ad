"""估值请求提速改造的行为锁定（ADR：熔断 + 缓存）。

两个优化点（2026-12-17）：
1. push2 熔断器：东财 push2 从云服务器持续性拒连时，原逻辑每次请求都白等
   4 次重试（~2s）才落到腾讯。连续网络失败达到阈值后熔断 15 分钟，期间
   直接走腾讯。测试锁定：熔断打开时不再请求东财。
2. 质量指标缓存：年报数据一年一变，原逻辑每次页面访问都实时抓三张报表。
   现在缓存 6 小时。测试锁定：命中缓存时不出网；失败结果不缓存。

测试间共享模块级熔断/缓存状态，fixture 里显式重置，避免用例互相污染。
"""
import pytest

from app.infra import fundamentals, market_data
from tests.test_valuation_sources import FakeResponse, _tencent_body


@pytest.fixture
def reset_circuit(monkeypatch):
    """重置 push2 熔断器，并禁止真实 sleep。"""
    monkeypatch.setattr(market_data.time, "sleep", lambda *_: None)
    orig = market_data._push2_circuit
    market_data._push2_circuit = {"fail": 0, "open_until": 0}
    yield
    market_data._push2_circuit = orig


@pytest.fixture
def reset_quality_cache():
    orig = fundamentals._quality_cache
    fundamentals._quality_cache = {"data": {}, "ts": {}}
    yield
    fundamentals._quality_cache = orig


class TestPush2Circuit:
    def test_network_failures_open_circuit(self, reset_circuit, monkeypatch):
        """连续网络失败达到阈值后，熔断打开（open_until 推到未来）。"""
        calls = {"em": 0}

        def boom_em(url, *a, **k):
            if "push2.eastmoney.com" in url:
                calls["em"] += 1
                raise ConnectionError("拒连")
            return FakeResponse(content=_tencent_body("贵州茅台", 1700.0, {44: 21400}))

        monkeypatch.setattr(market_data.requests, "get", boom_em)
        # 阈值 3 次：前两次失败仅计数，第三次触发熔断
        for _ in range(3):
            market_data.fetch_realtime_valuation("600519.SH")
        assert market_data._push2_circuit["fail"] == 3
        assert market_data._push2_circuit["open_until"] > 0
        # 每次请求 = 4 次东财尝试（https/http × 2）
        assert calls["em"] == 12

    def test_open_circuit_skips_eastmoney(self, reset_circuit, monkeypatch):
        """熔断打开期间：完全不请求东财，直接走腾讯拿数据。"""
        market_data._push2_circuit["fail"] = 99
        market_data._push2_circuit["open_until"] = market_data.time.time() + 999

        def boom_em(url, *a, **k):
            if "push2.eastmoney.com" in url:
                raise AssertionError("熔断期间不应请求东财")
            return FakeResponse(content=_tencent_body("贵州茅台", 1700.0, {44: 21400, 53: 25.6}))

        monkeypatch.setattr(market_data.requests, "get", boom_em)
        result = market_data.fetch_realtime_valuation("600519.SH")
        assert result["price"] == pytest.approx(1700.0)
        assert result["pe_ttm"] == pytest.approx(25.6)

    def test_success_resets_failure_count(self, reset_circuit, monkeypatch):
        """东财成功响应会把失败计数清零（间歇性故障不至于永久熔断）。"""
        market_data._push2_circuit["fail"] = 2
        monkeypatch.setattr(
            market_data.requests, "get",
            lambda *a, **k: FakeResponse(payload={"data": {"f43": 1700.0}}),
        )
        market_data.fetch_realtime_valuation("600519.SH")
        assert market_data._push2_circuit["fail"] == 0

    def test_data_missing_does_not_trip_circuit(self, reset_circuit, monkeypatch):
        """东财正常响应但字段缺失：不计熔断（数据问题 ≠ 拒连）。"""
        monkeypatch.setattr(
            market_data.requests, "get",
            lambda url, *a, **k: (
                FakeResponse(content=_tencent_body("x", 1.0))
                if "qt.gtimg.cn" in url
                else FakeResponse(payload={"data": {}})  # 东财响应正常但无 f43
            ),
        )
        market_data.fetch_realtime_valuation("600519.SH")
        assert market_data._push2_circuit["fail"] == 0


class TestQualityCache:
    def test_second_call_hits_cache(self, reset_quality_cache, monkeypatch):
        """第二次调用直接命中缓存，不再出网。"""
        fetch_count = {"n": 0}

        def fake_fetch(code):
            fetch_count["n"] += 1
            return {2024: {"roe": 30.0}}

        monkeypatch.setattr(fundamentals, "_fetch_a_share", fake_fetch)
        first = fundamentals.fetch_quality_metrics("600519.SH")
        second = fundamentals.fetch_quality_metrics("600519.SH")
        assert first == second == {2024: {"roe": 30.0}}
        assert fetch_count["n"] == 1

    def test_empty_result_not_cached(self, reset_quality_cache, monkeypatch):
        """失败（空结果）不缓存：下次访问会重试，上游恢复后自愈。"""
        fetch_count = {"n": 0}

        def fake_fetch(code):
            fetch_count["n"] += 1
            return {} if fetch_count["n"] == 1 else {2024: {"roe": 30.0}}

        monkeypatch.setattr(fundamentals, "_fetch_a_share", fake_fetch)
        assert fundamentals.fetch_quality_metrics("600519.SH") == {}
        assert fundamentals.fetch_quality_metrics("600519.SH") == {2024: {"roe": 30.0}}
        assert fetch_count["n"] == 2
