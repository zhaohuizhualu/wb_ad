"""筛选口径（纯函数）。

原来 A 股实时路径与港股/美股 DB 路径各自写了一遍「求均值 + 比阈值 + 组装行」，
两处四舍五入与判空写法略有差异，改一处极易漏另一处。这里合并为一个实现。

一个刻意的差异保留：A 股实时源存在整行指标缺失的脏数据，必须跳过；
DB 源没有这个问题，历史行为是不过滤。用 require_margin 显式表达，
而不是让两条路径继续各写一份。

条件扩展（2026-12）后，阈值不再只是毛利率/净利率/营收同比三项，
而是「指标键 → 下限」的映射：{metric: threshold}。旧的三参数入口保留，
内部统一委托给 matches_conditions，避免既有调用方（与测试）漂移。
"""

# 股息率是「最新快照」型指标：多年数据里取最新年份的非空值，而不是求均值。
LATEST_SNAPSHOT_METRICS = ("dividend_yield",)

# 筛选结果行固定携带的指标键：前端按已选条件动态生成列，
# 缺失的指标也要显式给出 None，避免前端把 undefined 当 0 或漏列。
RESULT_METRICS = (
    "gross_margin",
    "net_margin",
    "revenue_yoy",
    "net_profit_yoy",
    "roe",
    "eps",
    "ocf_per_share",
    "dividend_yield",
)


def average(values) -> "float | None":
    numbers = [v for v in values if v is not None]
    if not numbers:
        return None
    return sum(numbers) / len(numbers)


def latest_value(by_year: dict, key: str):
    """按年份升序取最后一个非空值（快照型指标的「最新值」）。"""
    value = None
    for year in sorted(by_year):
        current = by_year[year].get(key)
        if current is not None:
            value = current
    return value


def aggregate(years: dict) -> dict:
    """把 {年: {指标: 值}} 聚合为 {指标: 年均值}。

    股息率等快照型指标取最新非空值，其余取所有非空年份的算术平均。
    """
    keys = set()
    for year_data in years.values():
        keys.update(year_data.keys())

    result = {}
    for key in keys:
        if key in LATEST_SNAPSHOT_METRICS:
            result[key] = latest_value(years, key)
        else:
            result[key] = average([year_data.get(key) for year_data in years.values()])
    return result


def matches_conditions(metrics: dict, thresholds: dict) -> bool:
    """阈值都是「下限」语义；未设置（None）则不约束。

    设置了阈值但指标缺失/为 None 时视为不满足，避免把「无数据」当成「达标」。
    """
    for key, threshold in (thresholds or {}).items():
        if threshold is None:
            continue
        value = metrics.get(key)
        if value is None or value < threshold:
            return False
    return True


def matches(avg_gross_margin, avg_net_margin, avg_revenue_yoy,
            gross_margin_min, net_margin_min, revenue_yoy_min) -> bool:
    """旧三项阈值入口（保留兼容），内部委托给通用条件匹配。"""
    return matches_conditions(
        {
            "gross_margin": avg_gross_margin,
            "net_margin": avg_net_margin,
            "revenue_yoy": avg_revenue_yoy,
        },
        {
            "gross_margin": gross_margin_min,
            "net_margin": net_margin_min,
            "revenue_yoy": revenue_yoy_min,
        },
    )


def _round(value):
    return round(value, 2) if value is not None else None


def build_row_from_metrics(code, name, currency, years, metrics,
                           thresholds=None, require_margin: bool = False):
    """按聚合后的指标字典组装一行筛选结果；不满足条件返回 None。"""
    if require_margin and metrics.get("gross_margin") is None and metrics.get("net_margin") is None:
        return None
    if not matches_conditions(metrics, thresholds or {}):
        return None

    years_sorted = sorted(years)
    rounded = {key: _round(metrics.get(key)) for key in RESULT_METRICS}
    for key, value in metrics.items():
        if key not in rounded:
            rounded[key] = _round(value)
    return {
        "code": code,
        "name": name,
        "currency": currency,
        "year_range": f"{years_sorted[0]}-{years_sorted[-1]}",
        "year_count": len(years_sorted),
        # 三个旧字段保留给已有调用方，同时给出完整 metrics 供前端动态列使用
        "avg_gross_margin": rounded.get("gross_margin"),
        "avg_net_margin": rounded.get("net_margin"),
        "avg_revenue_yoy": rounded.get("revenue_yoy"),
        "metrics": rounded,
    }


def build_row(code, name, currency, years, gross_margins, net_margins, revenue_yoys,
              gross_margin_min, net_margin_min, revenue_yoy_min,
              require_margin: bool = False):
    """旧三项入口（保留兼容），内部委托给 build_row_from_metrics。"""
    metrics = {
        "gross_margin": average(gross_margins),
        "net_margin": average(net_margins),
        "revenue_yoy": average(revenue_yoys),
    }
    return build_row_from_metrics(
        code=code,
        name=name,
        currency=currency,
        years=years,
        metrics=metrics,
        thresholds={
            "gross_margin": gross_margin_min,
            "net_margin": net_margin_min,
            "revenue_yoy": revenue_yoy_min,
        },
        require_margin=require_margin,
    )
