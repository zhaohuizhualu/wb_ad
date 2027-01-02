"""港股财报解析（年报 + 中报，现金流按 STD_ITEM_CODE 归集）。

从 financials.py 拆出。接收 fetcher 实例以复用 _request / _append_period 等。
"""

import time


def fetch_hk(fetcher, stock_code):
    result = {
        "income": {},
        "cashflow": {},
        "income_quarter": {},
        "quarter_mode": "half_year",
        "currency": "HKD",
    }

    rows = fetcher._request("RPT_HKF10_FN_MAININDICATOR", stock_code, page_size=200)
    annual_rows = {}
    interim_rows = {}
    for row in rows:
        report_date = row.get("REPORT_DATE") or ""
        if len(report_date) < 4:
            continue
        year = int(report_date[:4])
        if year < 2015:
            continue
        date_type = row.get("DATE_TYPE_CODE")
        report_type = row.get("REPORT_TYPE") or ""
        if date_type == "001" or "年报" in report_type:
            # 同财年多份（重述/更正）按日期取最新，见 ADR 0004 缺陷 4
            annual_rows[year] = max(annual_rows.get(year, {}), row, key=lambda r: r.get("REPORT_DATE") or "")
        elif date_type == "002" or "中报" in report_type:
            interim_rows[year] = row

    for year, row in annual_rows.items():
        result["income"][year] = {
            "营业收入": row.get("OPERATE_INCOME"),
            "毛利润": row.get("GROSS_PROFIT"),
            "归属于母公司股东的净利润": row.get("HOLDER_PROFIT"),
        }

    for year in sorted(set(annual_rows.keys()) | set(interim_rows.keys())):
        interim = interim_rows.get(year)
        annual = annual_rows.get(year)

        if interim:
            fetcher._append_period(
                result, "%sH1" % year, year, "上半年",
                interim.get("OPERATE_INCOME"),
                interim.get("GROSS_PROFIT"),
                interim.get("HOLDER_PROFIT"),
                "half_year",
            )

        if interim and annual:
            fetcher._append_period(
                result, "%sH2" % year, year, "下半年",
                fetcher._diff(annual.get("OPERATE_INCOME"), interim.get("OPERATE_INCOME")),
                fetcher._diff(annual.get("GROSS_PROFIT"), interim.get("GROSS_PROFIT")),
                fetcher._diff(annual.get("HOLDER_PROFIT"), interim.get("HOLDER_PROFIT")),
                "half_year",
            )

    time.sleep(1)

    # 只取经营现金流与资本开支科目：不过滤时一家公司中报+年报的全科目
    # 行数逼近 pageSize 上限，年报序列会被截断（美股已踩过同款坑）
    hk_cash_items = '(STD_ITEM_CODE in ("003999","005005","005007"))'
    cashflow_rows = fetcher._request(
        "RPT_HKSK_FN_CASHFLOW", stock_code, page_size=500,
        extra_filter=hk_cash_items,
    )
    if cashflow_rows:
        result["currency"] = fetcher._currency_code(cashflow_rows[0].get("CURRENCY"), "HKD")
    result["cashflow"] = fetcher._build_annual_cashflow(
        cashflow_rows, ("005005", "005007")
    )
    result["cashflow_quarter"] = fetcher._half_year_fcf(
        cashflow_rows, ("005005", "005007")
    )
    time.sleep(1)

    return result
