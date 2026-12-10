"""投资决策日志持久化。"""
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.models import DecisionLog


class DecisionLogRepository:
    def __init__(self, db: Session):
        self.db = db

    def list(self, code=None) -> list:
        query = self.db.query(DecisionLog)
        if code:
            query = query.filter(DecisionLog.code == code.upper())
        return query.order_by(DecisionLog.log_date.desc(), DecisionLog.id.desc()).all()

    def get(self, log_id: int):
        return self.db.query(DecisionLog).filter(DecisionLog.id == log_id).first()

    def create(self, **fields) -> DecisionLog:
        record = DecisionLog(**fields)
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def update(self, record: DecisionLog, fields: dict) -> None:
        for key, value in fields.items():
            setattr(record, key, value)
        record.updated_at = func.now()
        self.db.commit()

    def delete(self, record: DecisionLog) -> None:
        self.db.delete(record)
        self.db.commit()
