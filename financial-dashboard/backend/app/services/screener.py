"""股票筛选用例。

两条数据路径，同一个筛选口径（domain/screening.py）：
  A 股 —— 东财实时全市场数据（不依赖本地库，覆盖面最广）
  港股/美股 —— 本地已同步的财报（东财接口口径不统一，先落库再筛）

筛选条件已从固定三项扩展为「指标键 → 下限」的映射；旧的三参数入口保留，
外部调用方无需改动。
"""
import time

from loguru import logger

from app.domain.screening import aggregate, build_row_from_metrics
from app.infra import screener_source
from app.repositories.metrics import MetricsRepository

# 市场 -> 代码后缀（港股/美股走本地库时的识别依据）
MARKET_SUFFIXES = {
    "港股": (".HK",),
    "美股": (".O", ".N", ".A"),
}

SUPPORTED_MARKETS = ("A股", "港股", "美股")

# 本地库路径：CompanyMetricValue.metric_key → 筛选结果行的指标键
LOCAL_METRIC_KEYS = {
    "roe": "roe",
    "eps_basic": "eps",
    "ocf_per_share": "ocf_per_share",
    "dividend_yield": "dividend_yield",
}

# 旧的三个阈值入参 → 统一指标键
LEGACY_THRESHOLD_MAP = {
    "gross_margin_min": "gross_margin",
    "net_margin_min": "net_margin",
    "revenue_yoy_min": "revenue_yoy",
}


def normalize_thresholds(thresholds=None, gross_margin_min=None,
                         net_margin_min=None, revenue_yoy_min=None) -> dict:
    """合并新式 thresholds 与旧式三参数，丢弃 None（未设置 ≠ 0）。"""
    merged = {k: v for k, v in (thresholds or {}).items() if v is not None}
    for param, metric in LEGACY_THRESHOLD_MAP.items():
        value = {
            "gross_margin_min": gross_margin_min,
            "net_margin_min": net_margin_min,
            "revenue_yoy_min": revenue_yoy_min,
        }[param]
        if value is not None:
            merged.setdefault(metric, value)
    return merged


class ScreenerService:
    def __init__(self, db):
        self.metrics = MetricsRepository(db)

    def screen(self, market, start_year, end_year, thresholds=None,
               gross_margin_min=None, net_margin_min=None,
               revenue_yoy_min=None) -> dict:
        if start_year > end_year:
            return self._failure(f"起始年份({start_year})不能大于终止年份({end_year})")
        if market not in SUPPORTED_MARKETS:
            return self._failure(f"不支持的市场: {market}")

        thresholds = normalize_thresholds(
            thresholds,
            gross_margin_min=gross_margin_min,
            net_margin_min=net_margin_min,
            revenue_yoy_min=revenue_yoy_min,
        )
        years = list(range(start_year, end_year + 1))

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
            row = build_row_from_metrics(
                code=code,
                name=info["name"],
                currency="CNY",
                years=year_data.keys(),
                metrics=aggregate(year_data),
                thresholds=thresholds,
                require_margin=True,
            )
            if row:
                results.append(row)
        return results

    def _screen_local(self, suffixes, years, thresholds) -> list:
        rows = self.metrics.screener_rows(suffixes, years[0], years[-1])
        if not rows:
            return []

        grouped = {}
        for company_id, code, name, currency, year, gross_margin, net_margin, revenue_yoy, net_profit_yoy in rows:
            info = grouped.setdefault(company_id, {
                "code": code, "name": name, "currency": currency or "CNY", "years": {},
            })
            info["years"][year] = {
                "gross_margin": gross_margin,
                "net_margin": net_margin,
                "revenue_yoy": revenue_yoy,
                "net_profit_yoy": net_profit_yoy,
            }

        # 补充指标来自全站指标值表；只并入已有财报年度的记录，避免凭空多出年份
        extra_rows = self.metrics.screener_extra_metrics(
            suffixes, years[0], years[-1], LOCAL_METRIC_KEYS.keys(),
        )
        for company_id, metric_key, year, value in extra_rows:
            info = grouped.get(company_id)
            if not info or year not in info["years"]:
                continue
            key = LOCAL_METRIC_KEYS.get(metric_key)
            if key:
                info["years"][year][key] = value

        results = []
        for info in grouped.values():
            row = build_row_from_metrics(
                code=info["code"],
                name=info["name"],
                currency=info["currency"],
                years=info["years"].keys(),
                metrics=aggregate(info["years"]),
                thresholds=thresholds,
            )
            if row:
                results.append(row)
        return results
