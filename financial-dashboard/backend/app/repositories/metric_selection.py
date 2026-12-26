"""公司扩展指标选择的持久化。"""
from sqlalchemy.orm import Session

from app.models.models import CompanyMetricSelection


class MetricSelectionRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_keys(self, code: str) -> list:
        rows = (
            self.db.query(CompanyMetricSelection)
            .filter(CompanyMetricSelection.code == code.upper())
            .order_by(CompanyMetricSelection.id.asc())
            .all()
        )
        return [row.metric_key for row in rows]

    def replace(self, code: str, keys: list) -> None:
        """整体替换某公司的选择（先清后写，保持调用方给的顺序）。"""
        normalized = code.upper()
        self.db.query(CompanyMetricSelection).filter(
            CompanyMetricSelection.code == normalized
        ).delete(synchronize_session=False)
        for key in keys:
            self.db.add(CompanyMetricSelection(code=normalized, metric_key=key))
        self.db.commit()
