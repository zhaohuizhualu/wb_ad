"""财务质量指标适配层（东财 datacenter）。

上游是「一行一个报表科目」的宽表，字段名与报表类型随市场不同
（A 股 RPT_DMSK_FN_*、港股 RPT_HKF10_FN_*、美股 RPT_USF10_FN_*）。
本模块把三套口径归一成同一个结构：

    {年份: {roe, roic, debt_asset_ratio, operating_cash, cash,
            interest_debt, eps, bps}}

上层只消费这个归一结构，不感知任何上游字段名。
"""
from concurrent.futures import ThreadPoolExecutor
import re
import time

import requests
from loguru import logger

from app.infra.common import EASTMONEY_HEADERS, keep_latest_by_date, num

DATACENTER_URL = "https://datacenter.eastmoney.com/securities/api/data/v1/get"
A_SHARE_MAIN_URL = "https://datacenter.eastmoney.com/securities/api/data/get"
MIN_YEAR = 2015

# 质量指标缓存：数据是「年报」口径，一年只更新一次，但每次公司详情页
# 访问都实时抓三张报表（约 1.5s，其中还有 2 个 0.5s 礼貌间隔）。
# 缓存 6 小时足够新鲜，页面二次访问起为 0ms。
# 失败结果不缓存——空 dict 立即透传，下次访问重试（上游恢复自愈）。
_quality_cache = {"data": {}, "ts": {}}
QUALITY_CACHE_TTL = 6 * 3600


def _request(report_name, stock_code, page_size=60, source=None) -> list:
    """东财 datacenter 通用查询。失败返回空列表（调用方按「无数据」降级）。"""
    params = {
        "reportName": report_name,
        "columns": "ALL",
        "filter": '(SECUCODE="%s")' % stock_code,
        "pageNumber": 1,
        "pageSize": page_size,
        "sortColumns": "REPORT_DATE",
        "sortTypes": "-1",
    }
    if source:
        params["source"] = source
        params["client"] = "PC"
    try:
        resp = requests.get(DATACENTER_URL, params=params, headers=EASTMONEY_HEADERS, timeout=30)
        if resp.status_code != 200:
            return []
        result = resp.json().get("result")
        return result.get("data") or [] if isinstance(result, dict) else []
    except Exception as e:
        logger.warning("请求 {} 失败: {}", report_name, e)
        return []


def _annual_rows(rows, report_type_key="REPORT_TYPE_CODE"):
    """同一财年可能有多期（快报/更正），只保留该年最晚的一条年度记录。"""
    by_year = {}
    for row in rows:
        date = row.get("REPORT_DATE") or ""
        if len(date) < 4 or "12-31" not in date:
            continue
        year = int(date[:4])
        if year < MIN_YEAR:
            continue
        keep_latest_by_date(by_year, year, {"date": date, "row": row}, date_key="date")
    return by_year


def _fetch_a_share(code: str) -> dict:
    """A 股：并发拉取主要指标 + 资产负债表 + 现金流量表。"""
    def _fetch_main():
        params = {
            "type": "RPT_F10_FINANCE_MAINFINADATA",
            "sty": "ALL",
            "filter": '(SECUCODE="%s")' % code,
            "p": 1, "ps": 60, "sr": -1, "st": "REPORT_DATE",
            "source": "HSF10", "client": "PC",
        }
        try:
            resp = requests.get(A_SHARE_MAIN_URL, params=params, headers=EASTMONEY_HEADERS, timeout=30)
            return (resp.json().get("result") or {}).get("data") or []
        except Exception as e:
            logger.warning("获取 {} 主要指标失败: {}", code, e)
            return []

    with ThreadPoolExecutor(max_workers=3) as pool:
        f_main = pool.submit(_fetch_main)
        f_bal = pool.submit(_request, "RPT_DMSK_FN_BALANCE", code)
        f_cf = pool.submit(_request, "RPT_DMSK_FN_CASHFLOW", code)
        rows, bal_rows, cf_rows = f_main.result(), f_bal.result(), f_cf.result()

    quality = {}
    for row in rows:
        if row.get("REPORT_TYPE") != "年报":
            continue
        date = row.get("REPORT_DATE") or ""
        # 与 _is_annual 对齐：上游偶发缺失 REPORT_DATE，直接 int("") 会抛
        # ValueError，让整家公司的质量指标全部丢失（见 ADR 0004 缺陷 3）。
        if len(date) < 4:
            continue
        year = int(date[:4])
        if year < MIN_YEAR:
            continue
        quality[year] = {
            "roe": num(row.get("ROEJQ")),            # 加权 ROE
            "roic": num(row.get("ROIC")),
            "debt_asset_ratio": num(row.get("ZCFZL")),
            "ocf_ps": num(row.get("MGJYXJJE")),      # 每股经营现金流
            "eps": num(row.get("EPSJB")),
            "bps": num(row.get("BPS")),
        }

    # 资产负债表：货币资金与有息负债（短借+长借+应付债券+一年内到期）
    for year, entry in _annual_rows(bal_rows).items():
        row = entry["row"]
        interest_debt = 0.0
        for key in ("SHORT_LOAN", "LONG_LOAN", "BOND_PAYABLE", "NONCURRENT_LIAB_1YEAR"):
            value = num(row.get(key))
            if value:
                interest_debt += value
        if year in quality:
            quality[year]["cash"] = num(row.get("MONETARYFUNDS")) or 0.0
            quality[year]["interest_debt"] = interest_debt

    # 现金流量表：经营现金流净额
    for year, entry in _annual_rows(cf_rows).items():
        if year in quality:
            quality[year]["operating_cash"] = num(entry["row"].get("NETCASH_OPERATE"))
    return quality


def _is_annual(row) -> bool:
    date = row.get("REPORT_DATE") or ""
    if len(date) < 4 or int(date[:4]) < MIN_YEAR:
        return False
    return (
        row.get("DATE_TYPE_CODE") == "001"
        or "年报" in (row.get("REPORT_TYPE") or "")
        or "12-31" in date
    )


def _sum_items(rows, cash_keywords, debt_keywords) -> dict:
    """按年汇总现金类与借款类科目（港美股资产负债表是明细科目长表）。"""
    items_by_year = {}
    for row in rows:
        if not _is_annual(row):
            continue
        year = int((row.get("REPORT_DATE") or "")[:4])
        items_by_year.setdefault(year, []).append(
            (row.get("ITEM_NAME") or "", num(row.get("AMOUNT")))
        )

    totals = {}
    for year, items in items_by_year.items():
        cash = debt = 0.0
        for name, amount in items:
            if amount is None:
                continue
            if any(keyword in name for keyword in cash_keywords):
                cash += amount
            elif any(keyword in name for keyword in debt_keywords):
                debt += amount
        totals[year] = {"cash": cash, "interest_debt": debt}
    return totals


def _fetch_hk(code: str) -> dict:
    """港股：主要指标 + 资产负债表明细。"""
    import time

    quality = {}
    for row in _request("RPT_HKF10_FN_MAININDICATOR", code, source="F10"):
        date = row.get("REPORT_DATE") or ""
        if len(date) < 4 or "12-31" not in date:
            continue
        year = int(date[:4])
        if year < MIN_YEAR:
            continue
        quality[year] = {
            "roe": num(row.get("ROE_AVG")),
            "roic": num(row.get("ROIC_YEARLY")),
            "debt_asset_ratio": num(row.get("DEBT_ASSET_RATIO")),
            "operating_cash": num(row.get("NETCASH_OPERATE")),
        }
    time.sleep(0.5)

    totals = _sum_items(
        _request("RPT_HKF10_FN_BALANCE", code, page_size=500, source="F10"),
        cash_keywords=("现金", "银行结余"),
        debt_keywords=("借款", "应付债券", "租赁负债"),
    )
    for year, values in totals.items():
        if year in quality:
            quality[year].update(values)
    return quality


def _fetch_us(code: str) -> dict:
    """美股：主要指标 + 资产负债表明细（财年以 REPORT_TYPE 形如 2024/FY 标识）。"""
    import time

    def fiscal_year(row):
        match = re.match(r"^(\d{4})/FY$", row.get("REPORT_TYPE") or "")
        return int(match.group(1)) if match else None

    quality = {}
    for row in _request("RPT_USF10_FN_GMAININDICATOR", code, source="F10"):
        year = fiscal_year(row)
        if not year or year < MIN_YEAR:
            continue
        quality[year] = {
            "roe": num(row.get("ROE_AVG")),
            "roic": num(row.get("ROIC_YEARLY")),
            "debt_asset_ratio": num(row.get("DEBT_ASSET_RATIO")),
            "operating_cash": None,   # 美股主要指标接口不返回 OCF
        }
    time.sleep(0.5)

    items_by_year = {}
    for row in _request("RPT_USF10_FN_BALANCE", code, page_size=500, source="F10"):
        year = fiscal_year(row)
        if not year or year < MIN_YEAR:
            continue
        items_by_year.setdefault(year, []).append(
            (row.get("ITEM_NAME") or "", num(row.get("AMOUNT")))
        )

    for year, items in items_by_year.items():
        if year not in quality:
            continue
        cash = debt = 0.0
        for name, amount in items:
            if amount is None:
                continue
            if any(k in name for k in ("现金", "现金及等价物", "短期投资")):
                cash += amount
            elif any(k in name for k in ("借款", "债务", "应付票据", "租赁负债")):
                debt += amount
        quality[year]["cash"] = cash
        quality[year]["interest_debt"] = debt
    return quality


def fetch_quality_metrics(code: str) -> dict:
    """按上市地选择口径，返回 {年份: 归一指标}。结果缓存 QUALITY_CACHE_TTL。"""
    c = code.upper()
    now = time.time()
    ts = _quality_cache["ts"].get(c)
    if ts is not None and now - ts < QUALITY_CACHE_TTL:
        return _quality_cache["data"][c]
    if c.endswith((".SH", ".SZ", ".BJ")):
        quality = _fetch_a_share(c)
    elif c.endswith(".HK"):
        quality = _fetch_hk(c)
    else:
        quality = _fetch_us(c)
    # 空结果（上游失败/无数据）不缓存，保留重试机会
    if quality:
        _quality_cache["data"][c] = quality
        _quality_cache["ts"][c] = now
    return quality
