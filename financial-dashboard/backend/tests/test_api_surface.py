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
    "GET /api/metric-catalog",
    "GET /api/companies/{code}/metric-selection",
    "PUT /api/companies/{code}/metric-selection",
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
    "GET /api/news/sources",
    "POST /api/news/sources",
    "PUT /api/news/sources/{source_id}",
    "DELETE /api/news/sources/{source_id}",
    "GET /api/news/items",
    "POST /api/news/refresh",
    "GET /api/news/status",
    "GET /api/blog-posts",
    "GET /api/investment-notes",
    "POST /api/investment-notes",
    "PUT /api/investment-notes/{note_id}",
    "DELETE /api/investment-notes/{note_id}",
    "GET /api/macro/buffett",
    "POST /api/macro/buffett/refresh",
    "GET /api/analysis/catalog",
    "GET /api/analysis/metric/{key}",
    "GET /api/analysis/company/{code}",
    "POST /api/analysis/refresh",
    "GET /api/account-profits",
    "POST /api/account-profits",
    "PUT /api/account-profits/{item_id}",
    "DELETE /api/account-profits/{item_id}",
}


def _flatten_routes(routes):
    """展开路由列表为可读 path/methods/name 的路由对象序列。

    starlette >= 1.10 把 include_router 挂载的子路由包装成 _IncludedRouter
    （无 path/name 属性，真实路由在 effective_candidates() 返回的
    _EffectiveRouteContext 里，path 已含 prefix）；旧版直接平铺 Route。
    两种结构展开成同一视图，路由快照才能跨版本稳定。
    """
    for route in routes:
        candidates = getattr(route, "effective_candidates", None)
        if candidates is not None:
            yield from _flatten_routes(candidates())
        else:
            yield route


def _route_keys(app):
    keys = set()
    for route in _flatten_routes(app.routes):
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
    unnamed = [
        getattr(r, "path", "?")
        for r in _flatten_routes(app_module.app.routes)
        if not getattr(r, "name", None)
    ]
    assert not unnamed, f"存在未命名路由: {unnamed}"


@pytest.mark.parametrize("path", ["/health", "/"])
def test_unauthenticated_probe_endpoints(client, path):
    assert client.get(path).status_code == 200
