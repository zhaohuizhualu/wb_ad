"""财务指标持久化。"""
from sqlalchemy.orm import Session

from app.models.models import CoreMetric


class MetricsRepository:
    def __init__(self, db: Session):
        self.db = db

    # ---- 查询 ----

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

    def find(self, company_id: int, year: int, report_type: str):
        return (
            self.db.query(CoreMetric)
            .filter(
                CoreMetric.company_id == company_id,
                CoreMetric.report_year == year,
                CoreMetric.report_type == report_type,
            )
            .first()
        )

    def non_annual_for_company(self, company_id: int) -> list:
        return (
            self.db.query(CoreMetric)
            .filter(CoreMetric.company_id == company_id, CoreMetric.report_type != "annual")
            .all()
        )

    # ---- 写入 ----

    def add(self, fields: dict) -> None:
        self.db.add(CoreMetric(**fields))

    def delete_annual_except(self, company_id: int, years: list) -> None:
        """删除该年度集合之外的年度记录（防止旧年份数据残留）。"""
        self.db.query(CoreMetric).filter(
            CoreMetric.company_id == company_id,
            CoreMetric.report_type == "annual",
            ~CoreMetric.report_year.in_(years),
        ).delete(synchronize_session=False)

    def delete(self, records: list) -> None:
        for record in records:
            self.db.delete(record)

    def commit(self) -> None:
        self.db.commit()

    def rollback(self) -> None:
        self.db.rollback()
