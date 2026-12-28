"""全站财务分析用例：目录检索、指标详情、公司指标与数据刷新。"""
from loguru import logger

from app.domain.analysis_catalog import (
    guides, metric_by_key, search_metrics, summary,
)
from app.domain.analysis_quarter import (
    core_quarter_rows, group_quarter_points, merge_quarter_rows,
)
from app.domain.errors import NotFoundError
from app.domain.securities import detect_market
from app.infra.analysis_source import (
    fetch_company_metric_values, fetch_company_quarterly_metric_values,
)
from app.models.models import CoreMetric
from app.repositories.analysis import AnalysisRepository
from app.repositories.company import CompanyRepository
from app.services.dividend_history import DividendHistoryService

# core_metrics 与全站目录的对齐关系，保证个股页与全站分析同口径。
_CORE_FIELDS = {
    "revenue": "currency",
    "gross_profit": "currency",
    "net_profit": "currency",
    "gross_margin": "percent",
    "net_margin": "percent",
    "free_cash_flow": "currency",
    "revenue_yoy": "percent",
    "gross_profit_yoy": "percent",
    "net_profit_yoy": "percent",
}

# 分红历史序列与全站指标 key / 单位的对齐关系（仅 A 股支持）。
_DIVIDEND_FIELDS = {
    "dividend_yield": ("yield_pct", "percent"),
    "dividend_amount": ("total_amount", "亿元"),
}


def _rows_from_core(db, company_id: int) -> list:
    """把个股页已经维护的 core_metrics 年度行映射到全站指标值。"""
    records = db.query(CoreMetric).filter(
        CoreMetric.company_id == company_id,
        CoreMetric.report_type == "annual",
    ).all()
    rows = []
    for record in records:
        for key, unit in _CORE_FIELDS.items():
            value = getattr(record, key, None)
            if value is None:
                continue
            rows.append({
                "metric_key": key,
                "report_year": int(record.report_year),
                "value": float(value),
                "unit": unit,
                "source": "core_metrics",
            })
    return rows


def _merge_rows(rows: list) -> list:
    """按 (metric_key, year) 去重，core_metrics 口径优先于东财主指标。"""
    merged = {}
    for row in rows:
        ident = (row["metric_key"], row["report_year"])
        if ident not in merged or row.get("source") == "core_metrics":
            merged[ident] = row
    return list(merged.values())


def _group_points(rows: list) -> tuple:
    """按 (company_id, metric_key) 归集 [{year, value}]，并返回最新年度与值。"""
    grouped = {}
    for row in rows:
        grouped.setdefault((row.company_id, row.metric_key), []).append(
            {"year": int(row.report_year), "value": float(row.value)}
        )
    for points in grouped.values():
        points.sort(key=lambda p: p["year"])
    return grouped


class AnalysisService:
    def __init__(self, db):
        self.db = db
        self.companies = CompanyRepository(db)
        self.repo = AnalysisRepository(db)

    def _rows_from_dividends(self, code: str) -> list:
        """把 A 股历年股息率与分红总额同步进全站指标值。"""
        if not code.upper().endswith((".SH", ".SZ", ".BJ")):
            return []
        try:
            history = DividendHistoryService(self.db).history(code)
        except Exception as exc:
            logger.warning("同步 {} 分红指标失败: {}", code, exc)
            return []
        rows = []
        for point in history.get("series") or []:
            year = point.get("year")
            for key, (field, unit) in _DIVIDEND_FIELDS.items():
                value = point.get(field)
                if year and value is not None:
                    rows.append({
                        "metric_key": key, "report_year": int(year),
                        "value": float(value), "unit": unit,
                        "source": "dividend_history",
                    })
        return rows

    def catalog(self, query="", category="", status="", market="") -> dict:
        metrics = search_metrics(query, category, status, market)
        coverage = self.repo.coverage()
        for metric in metrics:
            metric["coverage"] = coverage.get(
                metric["key"], {"companies": 0, "latest_year": None}
            )
        return {"summary": summary(), "guides": guides(), "metrics": metrics}

    def metric_detail(self, key: str, code: str = None) -> dict:
        metric = metric_by_key(key)
        if metric is None:
            raise NotFoundError("指标不存在")

        companies = {c.id: c for c in self.companies.all()}
        grouped = _group_points(self.repo.by_metric(key))
        series = []
        for (company_id, _), points in grouped.items():
            company = companies.get(company_id)
            if company is None:
                continue
            if code and company.code.upper() != code.upper():
                continue
            series.append({
                "code": company.code,
                "name": company.name,
                "market": detect_market(company.code),
                "points": points,
                "latest_year": points[-1]["year"],
                "latest": points[-1]["value"],
            })
        series.sort(key=lambda row: (-row["latest"], row["code"]))
        return {"metric": metric, "unit": metric["unit"], "series": series}

    def _quarterly_points(self, company) -> dict:
        """季度序列：本地单季核心指标优先，其余用东财季度披露行补齐。"""
        records = self.db.query(CoreMetric).filter(
            CoreMetric.company_id == company.id,
            CoreMetric.report_type != "annual",
        ).all()
        core_rows = core_quarter_rows(records)
        core_keys = {row["metric_key"] for row in core_rows}
        eastmoney_rows = [
            row for row in fetch_company_quarterly_metric_values(company.code)
            if row["metric_key"] not in core_keys
        ]
        return group_quarter_points(merge_quarter_rows(core_rows, eastmoney_rows))

    def company_metrics(self, code: str, period: str = "annual") -> dict:
        company = self.companies.get_by_code(code)
        if company is None:
            raise NotFoundError("公司不存在")

        if period == "quarterly":
            grouped = {
                (company.id, key): points
                for key, points in self._quarterly_points(company).items()
            }
        else:
            grouped = _group_points(self.repo.by_company(company.id))

        metrics = []
        for (_, key), points in grouped.items():
            definition = metric_by_key(key)
            if definition is None:
                continue
            item = {
                "key": key,
                "label": definition["label"],
                "category": definition["category"],
                "unit": definition["unit"],
                "formula": definition["formula"],
                "points": points,
                "latest_year": points[-1]["year"],
                "latest": points[-1]["value"],
            }
            if period == "quarterly":
                item["period_type"] = (
                    "half_year"
                    if any("H" in str(point["label"]) for point in points)
                    else "quarter"
                )
            metrics.append(item)
        metrics.sort(key=lambda m: (m["category"], m["key"]))
        return {
            "code": company.code, "name": company.name,
            "period": period, "metrics": metrics,
        }

    def refresh(self, code: str = None) -> dict:
        if code:
            company = self.companies.get_by_code(code)
            if company is None:
                raise NotFoundError("公司不存在")
            targets = [company]
        else:
            targets = self.companies.all()

        written, failed = 0, []
        for company in targets:
            try:
                rows = fetch_company_metric_values(company.code)
                for row in rows:
                    definition = metric_by_key(row["metric_key"])
                    row["unit"] = definition["unit"] if definition else "currency"
                    row["source"] = "eastmoney"
                rows = _merge_rows(
                    rows + _rows_from_core(self.db, company.id)
                    + self._rows_from_dividends(company.code)
                )
                written += self.repo.replace_for_company(company.id, rows)
            except Exception as exc:
                logger.warning("刷新 {} 全站指标失败: {}", company.code, exc)
                failed.append(company.code)
        return {"companies": len(targets), "values": written, "failed": failed}
