"""季度/半年度分析指标口径（领域层，纯规则，零 I/O）。

季度序列与个股页 ``/api/metrics/quarterly`` 共用同一套标签（``2024Q1``、
``2024H1`` 等），保证「其他指标趋势」切到季度时与页面其他图表的时间轴一致。
"""
from app.domain.analysis_catalog import metric_by_key

CORE_QUARTER_FIELDS = {
    "revenue": "currency",
    "gross_profit": "currency",
    "net_profit": "currency",
    "gross_margin": "percent",
    "net_margin": "percent",
    "free_cash_flow": "currency",
    "revenue_yoy": "percent",
    "gross_profit_yoy": "percent",
    "net_profit_yoy": "percent",
    "revenue_qoq": "percent",
    "gross_profit_qoq": "percent",
    "net_profit_qoq": "percent",
}

VALID_QUARTER_TYPES = {"q1", "q2", "q3", "q4", "h1", "h2"}


def year_from_label(label: str) -> int:
    """从 ``2024Q1`` / ``2024H1`` 标签取会计年度。"""
    return int(str(label)[:4])


def core_quarter_rows(records) -> list:
    """把 CoreMetric 季度/半年度行转成全站指标值行。

    CoreMetric 的季度行已是单季度口径（A 股逐季相减），数据可靠且与个股页
    季度图一致，因此季度合并时优先于东财主指标的累计披露行。
    """
    rows = []
    for record in records or []:
        report_type = str(getattr(record, "report_type", "") or "").lower()
        if report_type not in VALID_QUARTER_TYPES:
            continue
        label = "{}{}".format(record.report_year, report_type.upper())
        pair = {}
        for key in CORE_QUARTER_FIELDS:
            value = getattr(record, key, None)
            if value is None:
                continue
            value = float(value)
            rows.append({
                "metric_key": key, "period_label": label, "value": value,
                "source": "core_metrics",
            })
            pair[key] = value
        if "revenue" in pair and "gross_profit" in pair:
            rows.append({
                "metric_key": "operating_cost", "period_label": label,
                "value": round(pair["revenue"] - pair["gross_profit"], 4),
                "source": "core_metrics",
            })
    return rows


def merge_quarter_rows(*groups) -> list:
    """按 (metric_key, period_label) 去重，先出现的组优先。"""
    merged = {}
    for rows in groups:
        for row in rows or []:
            ident = (row["metric_key"], row["period_label"])
            if ident not in merged:
                merged[ident] = row
    return list(merged.values())


def group_quarter_points(rows: list) -> dict:
    """按 metric_key 归集按时间升序的 ``[{label, year, value}]``。"""
    grouped = {}
    for row in rows:
        definition = metric_by_key(row["metric_key"])
        if definition is None:
            continue
        grouped.setdefault(row["metric_key"], []).append({
            "label": row["period_label"],
            "year": year_from_label(row["period_label"]),
            "value": float(row["value"]),
        })
    for points in grouped.values():
        points.sort(key=lambda point: point["label"])
    return grouped
