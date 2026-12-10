"""行情源解析契约（characterization test）。

腾讯/东财接口的字段位置是按实测校准硬编码的（见 market_data.py 注释）。
这类"按下标取值"的解析最容易在拆分模块时被改错，而且错了不会抛异常，
只会静默返回错误数值——所以用固定报文把解析结果逐字段钉死。

用例中的报文是按代码所记录的字段布局构造的**合成报文**，用途是
锁定解析行为不变（重构前后一致），不代表对上游接口真实性的验证。
"""
import pytest

from app.infra import market_data


class FakeResponse:
    def __init__(self, content=b"", payload=None):
        self.content = content
        self._payload = payload

    def json(self):
        if self._payload is None:
            raise ValueError("响应不是 JSON")
        return self._payload


def _tencent_body(name, price, slots=None):
    """构造 qt.gtimg.cn 的 ~ 分隔报文（GBK 编码）。

    slots: {字段下标: 值}，用于放置 PE/PB/市值等按位置取值的字段。
    """
    fields = [""] * 60
    fields[0] = "1"
    fields[1] = name
    fields[3] = str(price)
    for idx, value in (slots or {}).items():
        fields[int(idx)] = str(value)
    return ('v_x="' + "~".join(fields) + '"').encode("gbk")


@pytest.fixture
def offline(monkeypatch):
    """清空股息率缓存，并让所有出网请求默认失败。"""

    def boom(*args, **kwargs):
        raise ConnectionError("测试环境禁止出网")

    monkeypatch.setattr(market_data.requests, "get", boom)
    monkeypatch.setattr(market_data.time, "sleep", lambda *_: None)
    return monkeypatch


# ------------------------------------------------------- 腾讯兜底源解析


def test_tencent_a_share_fields(offline):
    body = _tencent_body("贵州茅台", 1700.0, {39: 25.5, 44: 21400, 45: 21400, 46: 8.8, 52: 24.0, 53: 25.6})
    offline.setattr(market_data.requests, "get", lambda *a, **k: FakeResponse(content=body))

    result = market_data.fetch_realtime_valuation_tencent("600519.SH")
    assert result["price"] == pytest.approx(1700.0)
    assert result["name"] == "贵州茅台"
    assert result["market_cap"] == pytest.approx(21400e8)
    assert result["pe_ttm"] == pytest.approx(25.6)   # 优先 [53]
    assert result["pe_static"] == pytest.approx(24.0)
    assert result["pb"] == pytest.approx(8.8)


def test_tencent_hk_share_fields(offline):
    body = _tencent_body("泡泡玛特", 88.0, {39: 18.2, 44: 1200})
    offline.setattr(market_data.requests, "get", lambda *a, **k: FakeResponse(content=body))

    result = market_data.fetch_realtime_valuation_tencent("09992.HK")
    assert result["price"] == pytest.approx(88.0)
    assert result["market_cap"] == pytest.approx(1200e8)
    assert result["pe_ttm"] == pytest.approx(18.2)
    assert result["pb"] is None


def test_tencent_us_share_fields(offline):
    body = _tencent_body("苹果", 280.0, {39: 30.1, 45: 42000, 51: 40.5})
    offline.setattr(market_data.requests, "get", lambda *a, **k: FakeResponse(content=body))

    result = market_data.fetch_realtime_valuation_tencent("AAPL.O")
    assert result["price"] == pytest.approx(280.0)
    assert result["market_cap"] == pytest.approx(42000e8)
    assert result["pe_ttm"] == pytest.approx(30.1)
    assert result["pb"] == pytest.approx(40.5)


@pytest.mark.parametrize(
    "body",
    [
        b"no-quotes-here",
        b'v_x=""',
        ('v_x="' + "~".join(["1", "名", "代", "0.0"]) + '"').encode("gbk"),
    ],
    ids=["无引号", "空载荷", "价格为0"],
)
def test_tencent_invalid_payload_returns_empty(offline, body):
    offline.setattr(market_data.requests, "get", lambda *a, **k: FakeResponse(content=body))
    assert market_data.fetch_realtime_valuation_tencent("600519.SH") == {}


def test_tencent_network_error_returns_empty(offline):
    assert market_data.fetch_realtime_valuation_tencent("600519.SH") == {}


# ------------------------------------------------------- 主源 / 兜底链


def test_primary_source_field_mapping(offline):
    payload = {
        "data": {
            "f43": 1700.0,
            "f58": "贵州茅台",
            "f116": 2136000000000.0,
            "f162": 24.0,
            "f163": 0,        # 上游用 0 表示缺失，应归一为 None
            "f164": 25.1,
            "f167": 8.8,
        }
    }
    offline.setattr(market_data.requests, "get", lambda *a, **k: FakeResponse(payload=payload))

    result = market_data.fetch_realtime_valuation("600519.SH")
    assert result == {
        "price": 1700.0,
        "name": "贵州茅台",
        "market_cap": 2136000000000.0,
        "pe_ttm": None,
        "pe_static": 24.0,
        "pe_dynamic": 25.1,
        "pb": 8.8,
    }


def test_falls_back_to_tencent_when_primary_unavailable(offline):
    body = _tencent_body("贵州茅台", 1700.0, {44: 21400, 53: 25.6})

    def dispatch(url, *args, **kwargs):
        if "qt.gtimg.cn" in url:
            return FakeResponse(content=body)
        raise ConnectionError("东财不可用")

    offline.setattr(market_data.requests, "get", dispatch)

    result = market_data.fetch_realtime_valuation("600519.SH")
    assert result["price"] == pytest.approx(1700.0)
    assert result["pe_ttm"] == pytest.approx(25.6)


def test_returns_empty_when_all_sources_fail(offline):
    assert market_data.fetch_realtime_valuation("600519.SH") == {}
