"""财务指标持久化。"""
from sqlalchemy.orm import Session

from app.models.models import CoreMetric


class MetricsRepository:
    def __init__(self, db: Session):
        self.db = db

    def annual_for_company(self, company_id: int) -> list:
        """按年份升序返回某公司的年度指标。"""
        return (
            self.db.query(CoreMetric)
            .filter(CoreMetric.company_id == company_id, CoreMetric.report_type == "annual")
            .order_by(CoreMetric.report_year.asc())
            .all()
        )

    def annual_all(self) -> list:
        """全部公司的年度指标（按 company_id、年份升序）。"""
        return (
            self.db.query(CoreMetric)
            .filter(CoreMetric.report_type == "annual")
            .order_by(CoreMetric.company_id, CoreMetric.report_year.asc())
            .all()
        )
