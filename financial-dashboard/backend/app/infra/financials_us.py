"""美股财报解析（单季度，财年取自 REPORT_TYPE 而非 REPORT_DATE）。

从 financials.py 拆出。接收 fetcher 实例以复用 _request / _append_period 等。
"""

import re
import time


# ------------------------------------------------------------------
# ------------------------------------------------------------------
def fetch_us(fetcher, stock_code):
    result = {
        "income": {},
        "cashflow": {},
        "income_quarter": {},
        "quarter_mode": "single",
        "currency": "USD",
    }

    rows = fetcher._request("RPT_USF10_FN_GMAININDICATOR", stock_code, page_size=500)
    if rows:
        result["currency"] = fetcher._currency_code(
            rows[0].get("CURRENCY") or rows[0].get("CURRENCY_ABBR"), "USD"
        )

    # 报告期止日 → 财季标签：现金流的 REPORT_DATE 是日历日期，
    # 全站季度标签却是财年编号（FY2026Q1 止于 2026-01-25），必须对齐
    date_to_label = {}

    for row in rows:
        report_type = row.get("REPORT_TYPE") or ""
        # 美股财年可能与自然年不同（如英伟达 FY 截止 1 月），
        # 必须从 REPORT_TYPE 提取年份，而非 REPORT_DATE。
        # REPORT_TYPE 格式: "2025/FY", "2026/Q1", "2026/Q2" 等
        type_year_match = re.match(r"^(\d{4})/", report_type)
        if not type_year_match:
            continue
        year = int(type_year_match.group(1))
        if year < 2015:
            continue

        if row.get("DATE_TYPE_CODE") == "001" or report_type.endswith("/FY"):
            result["income"][year] = {
                "营业收入": row.get("OPERATE_INCOME"),
                "毛利润": row.get("GROSS_PROFIT"),
                "归属于母公司股东的净利润": row.get("PARENT_HOLDER_NETPROFIT"),
            }
            continue

        match = re.match(r"^\d{4}/Q([1-4])$", report_type)
        if not match:
            continue
        quarter = int(match.group(1))
        date_to_label[str(row.get("REPORT_DATE") or "")[:10]] = "%sQ%s" % (year, quarter)
        fetcher._append_period(
            result, "%sQ%s" % (year, quarter), year,
            fetcher._quarter_name(quarter),
            row.get("OPERATE_INCOME"),
            row.get("GROSS_PROFIT"),
            row.get("PARENT_HOLDER_NETPROFIT"),
            "quarter",
        )

    time.sleep(1)

    # 现金流按报告类型 + 科目过滤：不过滤时单季报/累计季报行会把
    # pageSize 挤爆，年报序列只剩最近两三年（年度 FCF 大面积缺失的根因）
    us_cash_items = '(STD_ITEM_CODE in ("003999","005002","005004"))'
    cashflow_rows = fetcher._request(
        "RPT_USSK_FN_CASHFLOW", stock_code, page_size=500,
        extra_filter='(REPORT_TYPE="年报")' + us_cash_items,
    )
    result["cashflow"] = fetcher._build_annual_cashflow(
        cashflow_rows, ("005002", "005004")
    )
    quarter_cash_rows = fetcher._request(
        "RPT_USSK_FN_CASHFLOW", stock_code, page_size=500,
        extra_filter='(REPORT_TYPE="单季报")' + us_cash_items,
    )
    result["cashflow_quarter"] = fetcher._us_quarter_fcf(
        quarter_cash_rows, ("005002", "005004"), date_to_label
    )
    time.sleep(1)

    return result
