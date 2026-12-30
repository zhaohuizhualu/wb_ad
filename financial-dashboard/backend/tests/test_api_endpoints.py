"""API 行为契约（characterization test）。

目的不是验证业务正确性，而是**把重构前的对外行为钉死**：
状态码、字段名、以及几处关键计算口径。重构（换持久化实现、
拆模块）后这些断言必须仍然成立，否则说明行为被改变了。

所有外部网络依赖都在用例里显式打桩，测试不联网、可离线重复执行。
"""
import re

import pytest


# ---------------------------------------------------------------- 夹具


@pytest.fixture
def portfolio_without_network(monkeypatch):
    """隔离持仓写入时的行情网络调用，只测持久化与返回契约。

    打桩位置是 infra 层（行情适配器），service 通过模块属性调用，
    因此这里替换后 service 侧自动生效。
    """
    from app.infra import market_data

    monkeypatch.setattr(market_data, "validate_stock_code", lambda code: (True, ""))
    monkeypatch.setattr(market_data, "fetch_last_close_price", lambda code: (123.45, "2026-12-09"))
    return market_data


@pytest.fixture
def companies_without_network(monkeypatch):
    """隔离「添加公司」时的抓取与名称查询。"""
    import app.services.companies as mod

    monkeypatch.setattr(mod, "sync_company_data", lambda target: None)
    monkeypatch.setattr(mod.market_data, "search_stock_name", lambda code: ("贵州茅台", True))
    return mod


@pytest.fixture
def fixed_fx(monkeypatch):
    import app.services.portfolio as mod

    monkeypatch.setattr(
        mod, "get_exchange_rates", lambda: {"USD": 7.0, "HKD": 0.9, "CNY": 1.0}
    )


# ---------------------------------------------------------------- 基础


def test_root_and_health(client):
    assert client.get("/").json()["status"] == "running"
    assert client.get("/health").json() == {"status": "ok"}


def test_companies_empty(client):
    assert client.get("/api/companies").json() == []


def test_company_create_then_list(client, companies_without_network):
    resp = client.post("/api/companies", json={"code": "600519"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["success"] is True
    assert body["code"] == "600519.SH"

    listed = client.get("/api/companies").json()
    assert len(listed) == 1
    assert listed[0]["code"] == "600519.SH"
    assert listed[0]["exchange"] == "A股"
    assert listed[0]["currency"] == "CNY"


def test_company_duplicate_rejected(client, companies_without_network):
    client.post("/api/companies", json={"code": "600519", "name": "贵州茅台"})
    resp = client.post("/api/companies", json={"code": "600519", "name": "贵州茅台"})
    assert resp.status_code == 400
    assert "已存在" in resp.json()["detail"]


# ---------------------------------------------------------------- 持仓


def test_portfolio_crud_roundtrip(client, portfolio_without_network):
    created = client.post(
        "/api/portfolio",
        json={"code": "AAPL", "name": "苹果", "market": "美股", "shares": 10, "avg_cost": 100},
    )
    assert created.status_code == 200
    item = created.json()
    assert item["code"] == "AAPL.O"
    assert item["last_price"] == 123.45
    item_id = item["id"]

    listed = client.get("/api/portfolio").json()
    assert [r["id"] for r in listed] == [item_id]

    updated = client.put(f"/api/portfolio/{item_id}", json={"shares": 20})
    assert updated.status_code == 200
    assert client.get("/api/portfolio").json()[0]["shares"] == 20

    assert client.delete(f"/api/portfolio/{item_id}").status_code == 200
    assert client.get("/api/portfolio").json() == []
    assert client.delete(f"/api/portfolio/{item_id}").status_code == 404


def test_portfolio_summary_currency_conversion(client, portfolio_without_network, fixed_fx):
    client.post(
        "/api/portfolio",
        json={"code": "AAPL", "name": "苹果", "market": "美股", "shares": 10, "avg_cost": 100},
    )
    body = client.get("/api/portfolio/summary").json()

    assert set(body) == {
        "markets",
        "grand_total",
        "grand_cost",
        "grand_profit",
        "grand_profit_rate",
        "exchange_rates",
    }
    # last_price 桩值 123.45 * 10 股 * USD 7.0
    assert body["grand_total"] == pytest.approx(8641.5)
    assert body["grand_cost"] == pytest.approx(7000.0)
    assert body["grand_profit"] == pytest.approx(1641.5)
    assert set(body["exchange_rates"]) == {"USD_CNY", "HKD_CNY", "updated_at"}


# ---------------------------------------------------------------- 已清仓股票


def test_closed_stock_crud_and_profit(client):
    created = client.post(
        "/api/closed-stocks",
        json={
            "code": "600519.SH",
            "name": "贵州茅台",
            "market": "A股",
            "buy_date": "2026-01-01",
            "sell_date": "2026-01-11",
            "shares": 100,
            "buy_price": 10,
            "sell_price": 12,
            "fee": 5,
        },
    )
    assert created.status_code == 200
    item_id = created.json()["id"]

    row = client.get("/api/closed-stocks").json()[0]
    assert row["buy_total"] == pytest.approx(1000.0)
    assert row["sell_total"] == pytest.approx(1200.0)
    assert row["profit"] == pytest.approx(195.0)
    assert row["profit_rate"] == pytest.approx(19.5)
    assert row["holding_days"] == 10
    assert row["annualized"] == pytest.approx(711.75)

    assert client.put(f"/api/closed-stocks/{item_id}", json={"notes": "复盘"}).status_code == 200
    assert client.delete(f"/api/closed-stocks/{item_id}").status_code == 200
    assert client.get("/api/closed-stocks").json() == []


# ---------------------------------------------------------------- 已清仓期权


def test_closed_option_sell_put_net_premium(client):
    created = client.post(
        "/api/closed-options",
        json={
            "underlying_code": "AAPL.O",
            "contract_code": "AAPL260117P00100000",
            "market": "美股",
            "option_type": "put",
            "direction": "sell",
            "strike_price": 100,
            "open_date": "2026-01-01",
            "close_date": "2026-01-31",
            "contracts": 1,
            "multiplier": 100,
            "open_premium": 2.0,
            "close_premium": 0.5,
            "fee": 1,
        },
    )
    assert created.status_code == 200

    row = client.get("/api/closed-options").json()[0]
    assert row["open_total"] == pytest.approx(200.0)
    assert row["close_total"] == pytest.approx(50.0)
    assert row["net_premium"] == pytest.approx(149.0)  # 200 - 50 - 1
    assert row["margin"] == pytest.approx(10000.0)
    assert row["profit_rate"] == pytest.approx(1.49)
    assert row["holding_days"] == 30


# ---------------------------------------------------------------- 分红


def test_dividend_crud_and_total(client):
    created = client.post(
        "/api/dividends",
        json={
            "code": "600519.SH",
            "name": "贵州茅台",
            "market": "A股",
            "shares": 1000,
            "dividend_per_share": 0.5,
            "pay_date": "2026-06-01",
        },
    )
    assert created.status_code == 200
    item_id = created.json()["id"]

    row = client.get("/api/dividends").json()[0]
    assert row["total"] == pytest.approx(500.0)

    filtered = client.get("/api/dividends", params={"market": "港股"}).json()
    assert filtered == []

    assert client.put(f"/api/dividends/{item_id}", json={"shares": 2000}).status_code == 200
    assert client.get("/api/dividends").json()[0]["total"] == pytest.approx(1000.0)
    assert client.delete(f"/api/dividends/{item_id}").status_code == 200


# ---------------------------------------------------------------- 账户收益


def test_account_profit_crud_and_cny_total(client, monkeypatch):
    """三条不同币种记录 → 折人民币合计；更新/删除/校验全链路。"""
    # 汇率抓取是外部 HTTP，测试固定汇率（与 test_fx.py 同思路）
    monkeypatch.setattr(
        "app.services.account_profit.get_exchange_rates",
        lambda: {"CNY": 1.0, "USD": 7.2, "HKD": 0.9},
    )

    created = client.post(
        "/api/account-profits",
        json={"year": 2026, "account": "A股账户", "profit": 10000, "currency": "CNY"},
    )
    assert created.status_code == 200
    item_id = created.json()["id"]

    assert client.post(
        "/api/account-profits",
        json={"year": 2026, "account": "美股账户", "profit": 500, "currency": "USD"},
    ).status_code == 200
    assert client.post(
        "/api/account-profits",
        json={"year": 2025, "account": "港股账户", "profit": -200, "currency": "HKD"},
    ).status_code == 200

    data = client.get("/api/account-profits").json()
    # 列表按年度倒序：2026 两条在前
    assert [i["year"] for i in data["items"]][:2] == [2026, 2026]
    # 合计 = 10000 + 500×7.2 - 200×0.9 = 13420
    assert data["total_cny"] == pytest.approx(13420.0)
    usd = next(i for i in data["items"] if i["currency"] == "USD")
    assert usd["profit_cny"] == pytest.approx(3600.0)

    # 按年度过滤
    only_2025 = client.get("/api/account-profits", params={"year": 2025}).json()
    assert len(only_2025["items"]) == 1
    assert only_2025["items"][0]["account"] == "港股账户"

    # 更新
    assert client.put(
        f"/api/account-profits/{item_id}", json={"profit": 12000}
    ).status_code == 200
    data = client.get("/api/account-profits").json()
    cny = next(i for i in data["items"] if i["currency"] == "CNY")
    assert cny["profit"] == 12000
    assert data["total_cny"] == pytest.approx(15420.0)

    # 删除
    assert client.delete(f"/api/account-profits/{item_id}").status_code == 200
    assert client.delete(f"/api/account-profits/{item_id}").status_code == 404


def test_account_profit_currency_and_year_validation(client):
    """币种与年度的非法值必须 400，而不是静默落库。"""
    assert client.post(
        "/api/account-profits",
        json={"year": 2026, "account": "测试", "profit": 1, "currency": "EUR"},
    ).status_code == 400
    assert client.post(
        "/api/account-profits",
        json={"year": 1899, "account": "测试", "profit": 1, "currency": "CNY"},
    ).status_code == 400
    # 币种大小写归一
    created = client.post(
        "/api/account-profits",
        json={"year": 2026, "account": "测试", "profit": 1, "currency": "usd"},
    )
    assert created.status_code == 200
    item_id = created.json()["id"]
    row = client.get("/api/account-profits").json()["items"][0]
    assert row["currency"] == "USD"
    assert client.delete(f"/api/account-profits/{item_id}").status_code == 200


# ---------------------------------------------------------------- 决策日志


def test_decision_log_crud_and_code_normalisation(client):
    created = client.post(
        "/api/decision-logs",
        json={"code": "aapl.o", "name": "苹果", "log_date": "2026-01-01", "thesis": "服务收入"},
    )
    assert created.status_code == 200
    log_id = created.json()["id"]

    rows = client.get("/api/decision-logs", params={"code": "AAPL.O"}).json()
    assert len(rows) == 1
    assert rows[0]["code"] == "AAPL.O"
    assert rows[0]["action"] == "买入"
    # 时间字段保持 SQLite 的 "YYYY-MM-DD HH:MM:SS" 文本格式（前端按此解析）
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}", rows[0]["created_at"])

    assert client.put(f"/api/decision-logs/{log_id}", json={"review": "验证"}).status_code == 200
    assert client.get("/api/decision-logs").json()[0]["review"] == "验证"
    assert client.delete(f"/api/decision-logs/{log_id}").status_code == 200
    assert client.delete(f"/api/decision-logs/{log_id}").status_code == 404


# ---------------------------------------------------------------- 只读查询


@pytest.mark.parametrize(
    "path",
    ["/api/metrics", "/api/metrics/quarterly", "/api/business-updates"],
)
def test_readonly_endpoints_empty(client, path):
    assert client.get(path).json() == []


def test_metrics_unknown_code_returns_empty(client):
    assert client.get("/api/metrics", params={"code": "000000.SH"}).json() == []
