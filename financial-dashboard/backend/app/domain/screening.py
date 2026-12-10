"""筛选口径（纯函数）。

原来 A 股实时路径与港股/美股 DB 路径各自写了一遍「求均值 + 比阈值 + 组装行」，
两处四舍五入与判空写法略有差异，改一处极易漏另一处。这里合并为一个实现。

一个刻意的差异保留：A 股实时源存在整行指标缺失的脏数据，必须跳过；
DB 源没有这个问题，历史行为是不过滤。用 require_margin 显式表达，
而不是让两条路径继续各写一份。
"""


def average(values) -> "float | None":
    numbers = [v for v in values if v is not None]
    if not numbers:
        return None
    return sum(numbers) / len(numbers)


def matches(avg_gross_margin, avg_net_margin, avg_revenue_yoy,
            gross_margin_min, net_margin_min, revenue_yoy_min) -> bool:
    """三个阈值都是「下限」语义；未设置（None）则不约束。"""
    if gross_margin_min is not None and (avg_gross_margin is None or avg_gross_margin < gross_margin_min):
        return False
    if net_margin_min is not None and (avg_net_margin is None or avg_net_margin < net_margin_min):
        return False
    if revenue_yoy_min is not None and (avg_revenue_yoy is None or avg_revenue_yoy < revenue_yoy_min):
        return False
    return True


def build_row(code, name, currency, years, gross_margins, net_margins, revenue_yoys,
              gross_margin_min, net_margin_min, revenue_yoy_min,
              require_margin: bool = False):
    """组装一行筛选结果；不满足条件返回 None。"""
    avg_gm = average(gross_margins)
    avg_nm = average(net_margins)
    avg_yoy = average(revenue_yoys)

    if require_margin and avg_gm is None and avg_nm is None:
        return None
    if not matches(avg_gm, avg_nm, avg_yoy, gross_margin_min, net_margin_min, revenue_yoy_min):
        return None

    years_sorted = sorted(years)
    return {
        "code": code,
        "name": name,
        "currency": currency,
        "year_range": f"{years_sorted[0]}-{years_sorted[-1]}",
        "year_count": len(years_sorted),
        "avg_gross_margin": round(avg_gm, 2) if avg_gm is not None else None,
        "avg_net_margin": round(avg_nm, 2) if avg_nm is not None else None,
        "avg_revenue_yoy": round(avg_yoy, 2) if avg_yoy is not None else None,
    }
