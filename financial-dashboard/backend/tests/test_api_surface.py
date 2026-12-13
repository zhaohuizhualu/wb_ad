"""路由契约快照。

把对外暴露的 HTTP 接口固定下来：重构可以移动代码，但不允许悄悄
增删路由。新增/删除接口时必须同步修改 EXPECTED_ROUTES——这是刻意的摩擦，
让接口变动成为一次显式决策，而不是副作用。
"""
import pytest

EXPECTED_ROUTES = {
    "GET /",
    "GET /health",
    "GET /openapi.json",
    "GET /docs",
    "GET /docs/oauth2-redirect",
    "GET /redoc",
    "GET /api/companies",
    "POST /api/companies",
    "GET /api/business-updates",
    "POST /api/data-refresh/{code}",
    "GET /api/stock-search",
    "GET /api/portfolio",
    "POST /api/portfolio",
    "PUT /api/portfolio/{item_id}",
    "DELETE /api/portfolio/{item_id}",
    "POST /api/portfolio/refresh-prices",
    "GET /api/portfolio/summary",
    "GET /api/portfolio/ytd-compare",
    "GET /api/portfolio/look-through",
    "GET /api/metrics",
    "GET /api/metrics/quarterly",
    "GET /api/closed-stocks",
    "POST /api/closed-stocks",
    "PUT /api/closed-stocks/{item_id}",
    "DELETE /api/closed-stocks/{item_id}",
    "GET /api/closed-options",
    "POST /api/closed-options",
    "PUT /api/closed-options/{item_id}",
    "DELETE /api/closed-options/{item_id}",
    "GET /api/screener",
    "GET /api/valuation",
    "GET /api/dividend-yield-history",
    "GET /api/decision-logs",
    "POST /api/decision-logs",
    "PUT /api/decision-logs/{log_id}",
    "DELETE /api/decision-logs/{log_id}",
    "GET /api/dividends",
    "POST /api/dividends",
    "PUT /api/dividends/{item_id}",
    "DELETE /api/dividends/{item_id}",
}


def _route_keys(app):
    keys = set()
    for route in app.routes:
        path = getattr(route, "path", None)
        if not path:
            continue
        for method in getattr(route, "methods", None) or ():
            if method in ("HEAD", "OPTIONS"):
                continue
            keys.add(f"{method} {path}")
    return keys


def test_route_surface_unchanged(app_module):
    actual = _route_keys(app_module.app)
    missing = EXPECTED_ROUTES - actual
    added = actual - EXPECTED_ROUTES
    assert not missing, f"路由被删除（属破坏性变更）: {sorted(missing)}"
    assert not added, f"出现未登记的新路由，请同步更新快照: {sorted(added)}"


def test_every_route_has_name(app_module):
    """未命名路由会污染 OpenAPI，且多为装饰器挂错的征兆。"""
    unnamed = [getattr(r, "path", "?") for r in app_module.app.routes if not getattr(r, "name", None)]
    assert not unnamed, f"存在未命名路由: {unnamed}"


@pytest.mark.parametrize("path", ["/health", "/"])
def test_unauthenticated_probe_endpoints(client, path):
    assert client.get(path).status_code == 200
