"""A 股全市场财务数据源（东财 RPT_LICO_FN_CPD）。

单个请求只能取 500 条，全市场一年 5000+ 条，多年份叠加后请求数上千。
因此这里做两阶段并发：先并发取各年第 1 页拿到总数，再把剩余页扁平化
交给一个 30 线程的池子。优化前后耗时从约 4 分钟降到约 15 秒。

对外只暴露 `fetch_all_years(years) -> {year: [item]}`，上层不感知分页。
"""
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed

import requests
from loguru import logger

from app.infra.common import num

PAGE_SIZE = 500
MAX_WORKERS = 30
DATA_URL = "https://datacenter.eastmoney.com/securities/api/data/v1/get"
COLUMNS = (
    "SECUCODE,SECURITY_NAME_ABBR,XSMLL,YSTZ,SJLTZ,"
    "TOTAL_OPERATE_INCOME,PARENT_NETPROFIT,"
    "WEIGHTAVG_ROE,BASIC_EPS,MGJYXJJE,ZXGXL"
)

_session = None


def _http_session() -> requests.Session:
    """带连接池的共享 Session（requests.Session 跨线程发请求是安全的）。"""
    global _session
    if _session is None:
        session = requests.Session()
        session.headers.update({
            "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                           "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"),
            "Referer": "https://data.eastmoney.com/",
        })
        adapter = requests.adapters.HTTPAdapter(
            pool_connections=50, pool_maxsize=50, max_retries=1
        )
        session.mount("https://", adapter)
        session.mount("http://", adapter)
        _session = session
    return _session


def fetch_page(report_date: str, page: int):
    """拉取单页，返回 (report_date, page, items, total)。失败返回空。"""
    params = {
        "reportName": "RPT_LICO_FN_CPD",
        "columns": COLUMNS,
        # 在 API 层直接过滤 A 股，数据量减半（11536 -> 5582）
        "filter": f"(REPORTDATE='{report_date}')(SECURITY_TYPE=\"A股\")",
        "pageNumber": page,
        "pageSize": PAGE_SIZE,
        "sortColumns": "TOTAL_OPERATE_INCOME",
        "sortTypes": "-1",
        "source": "WEB",
        "client": "WEB",
    }
    try:
        resp = _http_session().get(DATA_URL, params=params, timeout=15)
        if resp.status_code != 200:
            logger.warning("拉取 {} 第{}页失败: HTTP {}", report_date, page, resp.status_code)
            return report_date, page, [], 0
        result = resp.json().get("result")
        if not isinstance(result, dict):
            return report_date, page, [], 0
        return report_date, page, result.get("data") or [], result.get("count", 0) or 0
    except Exception as e:
        logger.error("拉取 {} 第{}页异常: {}", report_date, page, e)
        return report_date, page, [], 0


def _total_pages(total: int) -> int:
    return (total + PAGE_SIZE - 1) // PAGE_SIZE


def fetch_all_years(years) -> dict:
    """并发拉取所有年份的全市场年度数据。"""
    year_items = {year: [] for year in years}
    year_page_info = {}   # {year: (items, remaining_pages)}

    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        futures = {
            executor.submit(fetch_page, f"{year}-12-31", 1): year for year in years
        }
        for future in as_completed(futures):
            year = futures[future]
            try:
                _, _, items, total = future.result()
                if total > 0 and items:
                    pages = _total_pages(total)
                    year_page_info[year] = (items, list(range(2, pages + 1)))
                    logger.info("A 股 {} 年报: 总计 {} 条, {} 页", year, total, pages)
                elif items:
                    # 上游未返回 count 时不能把已取到的整页丢掉（见 ADR 0004 缺陷 5）。
                    # 没有总数就无法知道后续页数，但至少首页数据是可用的。
                    year_page_info[year] = (items, [])
                    logger.warning(
                        "A 股 {} 年报: 缺少总数，仅保留已取到的 {} 条", year, len(items)
                    )
                else:
                    year_page_info[year] = ([], [])
                    logger.warning("A 股 {} 年报: 无数据", year)
            except Exception as e:
                logger.error("拉取 {} 年第1页失败: {}", year, e)
                year_page_info[year] = ([], [])

    tasks = [
        (year, f"{year}-12-31", page)
        for year, (_, remaining) in year_page_info.items()
        for page in remaining
    ]
    logger.info("总共需要拉取 {} 个额外页面", len(tasks))

    if tasks:
        with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
            futures = {
                executor.submit(fetch_page, report_date, page): (year, page)
                for year, report_date, page in tasks
            }
            for future in as_completed(futures):
                year, page = futures[future]
                try:
                    _, _, items, _ = future.result()
                    if items:
                        year_page_info[year][0].extend(items)
                except Exception as e:
                    logger.error("拉取 {} 年第{}页失败: {}", year, page, e)

    for year, (items, _) in year_page_info.items():
        year_items[year] = items
        logger.info("A 股 {} 年报: 最终获取 {} 条", year, len(items))
    return year_items


def group_by_company(year_items: dict) -> dict:
    """把「按年份的扁平行」重组成 {代码: {name, years: {year: {...}}}}。"""
    grouped = defaultdict(lambda: {"name": "", "years": {}})
    for year, items in year_items.items():
        for item in items:
            code = item.get("SECUCODE", "")
            if not code:
                continue
            info = grouped[code]
            info["name"] = item.get("SECURITY_NAME_ABBR", "")

            revenue = num(item.get("TOTAL_OPERATE_INCOME"))
            net_profit = num(item.get("PARENT_NETPROFIT"))
            # 净利率上游不直接给，由净利润/营收推；营收 <= 0 时无意义
            net_margin = None
            if revenue and net_profit is not None and revenue > 0:
                net_margin = net_profit / revenue * 100

            info["years"][year] = {
                "gross_margin": num(item.get("XSMLL")),
                "net_margin": net_margin,
                "revenue_yoy": num(item.get("YSTZ")),
                # 以下为「条件筛选」可选指标：东财同接口直接给出，缺失/占位符归为 None
                "net_profit_yoy": num(item.get("SJLTZ")),
                "roe": num(item.get("WEIGHTAVG_ROE")),
                "eps": num(item.get("BASIC_EPS")),
                "ocf_per_share": num(item.get("MGJYXJJE")),
                "dividend_yield": num(item.get("ZXGXL")),
            }
    return grouped
