"""全站财务指标目录的查询与过滤规则（领域层，零 I/O）。

所有候选指标在 ``analysis_metrics`` 中登记一次；这里只负责：
- 按关键词（名称、别名、key、公式、说明）搜索；
- 按类别 / 数据状态 / 适用市场筛选；
- 提供分类与汇总统计。
"""
from app.domain.analysis_guides import annotate_metrics, category_guides
from app.domain.analysis_metrics import find_metric, metric_definitions

CATEGORY_ORDER = [
    "规模", "盈利", "成长", "偿债", "营运",
    "现金流", "每股", "分红", "估值", "复合",
]


def analysis_metrics() -> list:
    """完整候选指标目录（含白话解读），保持登记顺序。"""
    return annotate_metrics(metric_definitions())


def metric_by_key(key: str):
    """按 key 取指标定义（含白话解读），不存在返回 None。"""
    metric = find_metric(key)
    if metric is None:
        return None
    return annotate_metrics([metric])[0]


def categories() -> list:
    """分类列表，按业务逻辑顺序。"""
    return list(CATEGORY_ORDER)


def _matches_query(metric: dict, query: str) -> bool:
    text = " ".join([
        metric["key"],
        metric["label"],
        metric["description"],
        metric["formula"],
        " ".join(metric["aliases"]),
    ]).lower()
    return query.lower() in text


def _matches_market(metric: dict, market: str) -> bool:
    allowed = metric["markets"]
    return not allowed or market in allowed


def search_metrics(query: str = "", category: str = "", status: str = "", market: str = "") -> list:
    """按关键词与条件过滤候选指标。

    - ``query`` 命中名称/别名/key/公式/说明任一处（不区分大小写）；
    - ``category`` / ``status`` 精确匹配；
    - ``market`` 为「A股」「港股」「美股」时，只保留适用该市场的指标。
    """
    q = (query or "").strip()
    result = []
    for metric in analysis_metrics():
        if q and not _matches_query(metric, q):
            continue
        if category and metric["category"] != category:
            continue
        if status and metric["status"] != status:
            continue
        if market and not _matches_market(metric, market):
            continue
        result.append(metric)
    return result


def summary() -> dict:
    """目录规模统计，供前端展示与测试锁定。"""
    metrics = analysis_metrics()
    ready = sum(1 for m in metrics if m["status"] == "ready")
    return {
        "total": len(metrics),
        "ready": ready,
        "planned": len(metrics) - ready,
        "categories": categories(),
    }


def guides() -> list:
    """面向新手的分类导览（按业务顺序，含子分组与统计）。"""
    return category_guides()
