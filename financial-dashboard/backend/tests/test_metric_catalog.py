"""统一指标目录与按公司加载扩展指标：领域规则 + API 契约。"""
import pytest

BASE = "/api/metric-catalog"


def _company(db_session, code: str, name: str):
    from app.models.models import Company

    record = Company(code=code, name=name, exchange="", currency="CNY")
    db_session.add(record)
    db_session.commit()
    db_session.refresh(record)
    return record


@pytest.fixture
def maotai(db_session):
    return _company(db_session, "600519.SH", "贵州茅台")


@pytest.fixture
def hk_company(db_session):
    return _company(db_session, "09992.HK", "泡泡玛特")


def test_catalog_keys_unique_and_has_defaults_and_optionals():
    from app.domain.metric_catalog import all_metrics

    metrics = all_metrics()
    keys = [m["key"] for m in metrics]
    assert len(keys) == len(set(keys))

    by_key = {m["key"]: m for m in metrics}
    for key in (
        "revenue", "gross_profit", "net_profit", "gross_margin", "net_margin",
        "free_cash_flow", "revenue_yoy", "gross_profit_yoy", "net_profit_yoy",
    ):
        assert by_key[key]["default"] is True
        assert by_key[key]["markets"] == []

    assert by_key["dividend_yield"]["default"] is False
    assert by_key["dividend_amount"]["default"] is False
    assert by_key["dividend_yield"]["markets"] == ["A股"]
    for metric in metrics:
        assert metric["label"]
        assert metric["description"]
        assert metric["unit"] in ("currency", "percent", "亿元")


def test_optional_metrics_only_available_for_a_shares():
    from app.domain.metric_catalog import available_optional_metrics

    for code in ("600519.SH", "000001.SZ", "430047.BJ"):
        keys = [m["key"] for m in available_optional_metrics(code)]
        assert keys == ["dividend_yield", "dividend_amount"]

    for code in ("09992.HK", "AAPL.O", "NVDA.N"):
        assert available_optional_metrics(code) == []


def test_normalize_selection_dedupes_orders_and_reports_invalid():
    from app.domain.metric_catalog import normalize_selection

    selected, invalid = normalize_selection(
        "600519.SH",
        ["dividend_amount", "dividend_yield", "dividend_yield", "nope"],
    )
    assert selected == ["dividend_yield", "dividend_amount"]
    assert invalid == ["nope"]

    selected, invalid = normalize_selection("09992.HK", ["dividend_yield"])
    assert selected == []
    assert invalid == ["dividend_yield"]


def test_catalog_api_returns_all_metrics(client):
    body = client.get(BASE).json()
    assert isinstance(body, list)
    keys = [m["key"] for m in body]
    assert "revenue" in keys and "dividend_yield" in keys
    assert any(m["default"] for m in body)
    assert any(not m["default"] for m in body)


def test_selection_initially_empty_and_lists_available_optionals(client, maotai, hk_company):
    body = client.get("/api/companies/600519.SH/metric-selection").json()
    assert body["code"] == "600519.SH"
    assert body["selected"] == []
    assert [m["key"] for m in body["optional_metrics"]] == ["dividend_yield", "dividend_amount"]
    assert all(m["default"] for m in body["default_metrics"])
    assert len(body["default_metrics"]) >= 9

    hk = client.get("/api/companies/09992.HK/metric-selection").json()
    assert hk["optional_metrics"] == []
    assert hk["selected"] == []


def test_selection_unknown_company_returns_404(client):
    assert client.get("/api/companies/NOPE.O/metric-selection").status_code == 404
    assert client.put(
        "/api/companies/NOPE.O/metric-selection", json={"selected": []}
    ).status_code == 404


def test_selection_persists_per_company_and_normalizes(client, maotai, hk_company):
    saved = client.put(
        "/api/companies/600519.SH/metric-selection",
        json={"selected": ["dividend_amount", "dividend_yield", "dividend_yield"]},
    )
    assert saved.status_code == 200
    assert saved.json()["selected"] == ["dividend_yield", "dividend_amount"]

    fetched = client.get("/api/companies/600519.SH/metric-selection").json()
    assert fetched["selected"] == ["dividend_yield", "dividend_amount"]

    # 小写代码也能命中同一家公司
    lower = client.get("/api/companies/600519.sh/metric-selection").json()
    assert lower["code"] == "600519.SH"
    assert lower["selected"] == ["dividend_yield", "dividend_amount"]

    # PUT 为整体替换，而不是追加
    replaced = client.put(
        "/api/companies/600519.SH/metric-selection",
        json={"selected": ["dividend_amount"]},
    ).json()
    assert replaced["selected"] == ["dividend_amount"]

    # 另一家公司不受影响
    hk = client.get("/api/companies/09992.HK/metric-selection").json()
    assert hk["selected"] == []

    cleared = client.put(
        "/api/companies/600519.SH/metric-selection", json={"selected": []}
    ).json()
    assert cleared["selected"] == []


def test_selection_rejects_unknown_or_unavailable_metric(client, maotai, hk_company):
    resp = client.put(
        "/api/companies/600519.SH/metric-selection",
        json={"selected": ["dividend_yield", "unknown"]},
    )
    assert resp.status_code == 400
    # 校验失败时不得写入半截结果
    assert client.get("/api/companies/600519.SH/metric-selection").json()["selected"] == []

    resp = client.put(
        "/api/companies/09992.HK/metric-selection",
        json={"selected": ["dividend_yield"]},
    )
    assert resp.status_code == 400

    # 缺少 selected 字段属于非法请求，不能当成「清空」
    assert client.put("/api/companies/600519.SH/metric-selection", json={}).status_code == 422
