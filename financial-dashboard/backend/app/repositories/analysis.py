"""全站财务指标值仓储：只做持久化，不含业务计算。"""
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.models import CompanyMetricValue


class AnalysisRepository:
    def __init__(self, db: Session):
        self.db = db

    def replace_for_company(self, company_id: int, rows: list) -> int:
        """整体替换某公司的指标值；返回写入条数。"""
        self.db.query(CompanyMetricValue).filter(
            CompanyMetricValue.company_id == company_id
        ).delete(synchronize_session=False)
        for row in rows:
            self.db.add(CompanyMetricValue(
                company_id=company_id,
                metric_key=row["metric_key"],
                report_year=row["report_year"],
                value=row["value"],
                unit=row["unit"],
                source=row.get("source", ""),
            ))
        self.db.commit()
        return len(rows)

    def by_metric(self, metric_key: str) -> list:
        return self.db.query(CompanyMetricValue).filter(
            CompanyMetricValue.metric_key == metric_key
        ).order_by(
            CompanyMetricValue.company_id, CompanyMetricValue.report_year
        ).all()

    def by_company(self, company_id: int) -> list:
        return self.db.query(CompanyMetricValue).filter(
            CompanyMetricValue.company_id == company_id
        ).order_by(
            CompanyMetricValue.metric_key, CompanyMetricValue.report_year
        ).all()

    def coverage(self) -> dict:
        """按指标汇总覆盖公司数与最新年度。"""
        rows = self.db.query(
            CompanyMetricValue.metric_key,
            func.count(func.distinct(CompanyMetricValue.company_id)).label("companies"),
            func.max(CompanyMetricValue.report_year).label("latest_year"),
        ).group_by(CompanyMetricValue.metric_key).all()
        return {
            row.metric_key: {
                "companies": int(row.companies),
                "latest_year": int(row.latest_year) if row.latest_year else None,
            }
            for row in rows
        }
