"""股票筛选用例。

两条数据路径，同一个筛选口径（domain/screening.py）：
  A 股 —— 东财实时全市场数据（不依赖本地库，覆盖面最广）
  港股/美股 —— 本地已同步的财报（东财接口口径不统一，先落库再筛）
"""
import time

from loguru import logger

from app.domain.screening import build_row
from app.infra import screener_source
from app.repositories.metrics import MetricsRepository

# 市场 -> 代码后缀（港股/美股走本地库时的识别依据）
MARKET_SUFFIXES = {
    "港股": (".HK",),
    "美股": (".O", ".N", ".A"),
}

SUPPORTED_MARKETS = ("A股", "港股", "美股")


class ScreenerService:
    def __init__(self, db):
        self.metrics = MetricsRepository(db)

    def screen(self, market, start_year, end_year, gross_margin_min,
               net_margin_min, revenue_yoy_min) -> dict:
        if start_year > end_year:
            return self._failure(f"起始年份({start_year})不能大于终止年份({end_year})")
        if market not in SUPPORTED_MARKETS:
            return self._failure(f"不支持的市场: {market}")

        years = list(range(start_year, end_year + 1))
        thresholds = {
            "gross_margin_min": gross_margin_min,
            "net_margin_min": net_margin_min,
            "revenue_yoy_min": revenue_yoy_min,
        }

        if market == "A股":
            results = self._screen_a_share(years, thresholds)
        else:
            results = self._screen_local(MARKET_SUFFIXES[market], years, thresholds)

        results.sort(key=lambda row: row.get("avg_gross_margin") or 0, reverse=True)
        return {
            "success": True,
            "message": f"找到 {len(results)} 家符合条件的公司",
            "results": results,
            "total": len(results),
        }

    @staticmethod
    def _failure(message: str) -> dict:
        return {"success": False, "message": message, "results": [], "total": 0}

    def _screen_a_share(self, years, thresholds) -> list:
        started = time.time()
        year_items = screener_source.fetch_all_years(years)
        logger.info("数据拉取完成，耗时 {:.1f}s", time.time() - started)

        grouped = screener_source.group_by_company(year_items)
        results = []
        for code, info in grouped.items():
            year_data = info["years"]
            if not year_data:
                continue
            row = build_row(
                code=code,
                name=info["name"],
                currency="CNY",
                years=year_data.keys(),
                gross_margins=[v["gross_margin"] for v in year_data.values()],
                net_margins=[v["net_margin"] for v in year_data.values()],
                revenue_yoys=[v["revenue_yoy"] for v in year_data.values()],
                require_margin=True,
                **thresholds,
            )
            if row:
                results.append(row)
        return results

    def _screen_local(self, suffixes, years, thresholds) -> list:
        rows = self.metrics.screener_rows(suffixes, years[0], years[-1])
        if not rows:
            return []

        grouped = {}
        for company_id, code, name, currency, year, gross_margin, net_margin, revenue_yoy in rows:
            info = grouped.setdefault(company_id, {
                "code": code, "name": name, "currency": currency or "CNY",
                "years": set(), "gross_margins": [], "net_margins": [], "revenue_yoys": [],
            })
            info["years"].add(year)
            if gross_margin is not None:
                info["gross_margins"].append(gross_margin)
            if net_margin is not None:
                info["net_margins"].append(net_margin)
            if revenue_yoy is not None:
                info["revenue_yoys"].append(revenue_yoy)

        results = []
        for info in grouped.values():
            row = build_row(
                code=info["code"],
                name=info["name"],
                currency=info["currency"],
                years=info["years"],
                gross_margins=info["gross_margins"],
                net_margins=info["net_margins"],
                revenue_yoys=info["revenue_yoys"],
                **thresholds,
            )
            if row:
                results.append(row)
        return results
