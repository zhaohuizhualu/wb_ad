"""财务指标持久化。"""
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.models.models import Company, CompanyMetricValue, CoreMetric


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

    def annual_for_company_desc(self, company_id: int) -> list:
        return (
            self.db.query(CoreMetric)
            .filter(CoreMetric.company_id == company_id, CoreMetric.report_type == "annual")
            .order_by(CoreMetric.report_year.desc())
            .all()
        )

    def non_annual_for_company_desc(self, company_id: int) -> list:
        return (
            self.db.query(CoreMetric)
            .filter(CoreMetric.company_id == company_id, CoreMetric.report_type != "annual")
            .order_by(CoreMetric.report_year.desc(), CoreMetric.report_type.desc())
            .all()
        )

    def annual_all_desc(self) -> list:
        return (
            self.db.query(CoreMetric)
            .filter(CoreMetric.report_type == "annual")
            .order_by(CoreMetric.report_year.desc())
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

    def screener_rows(self, suffixes: tuple, start_year: int, end_year: int) -> list:
        """筛选用的宽表：公司 + 年度毛利率/净利率/营收增速/净利增速。"""
        code_filters = [Company.code.endswith(suffix) for suffix in suffixes]
        return (
            self.db.query(
                Company.id,
                Company.code,
                Company.name,
                Company.currency,
                CoreMetric.report_year,
                CoreMetric.gross_margin,
                CoreMetric.net_margin,
                CoreMetric.revenue_yoy,
                CoreMetric.net_profit_yoy,
            )
            .join(Company, Company.id == CoreMetric.company_id)
            .filter(and_(
                CoreMetric.report_type == "annual",
                CoreMetric.report_year >= start_year,
                CoreMetric.report_year <= end_year,
                or_(*code_filters),
            ))
            .all()
        )

    def screener_extra_metrics(self, suffixes: tuple, start_year: int, end_year: int,
                               metric_keys) -> list:
        """筛选补充指标：从全站指标值表按公司/年度取（ROE、每股指标、股息率等）。

        返回 (company_id, metric_key, report_year, value) 四元组列表。
        """
        code_filters = [Company.code.endswith(suffix) for suffix in suffixes]
        return (
            self.db.query(
                CompanyMetricValue.company_id,
                CompanyMetricValue.metric_key,
                CompanyMetricValue.report_year,
                CompanyMetricValue.value,
            )
            .join(Company, Company.id == CompanyMetricValue.company_id)
            .filter(and_(
                CompanyMetricValue.report_year >= start_year,
                CompanyMetricValue.report_year <= end_year,
                CompanyMetricValue.metric_key.in_(list(metric_keys)),
                or_(*code_filters),
            ))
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
