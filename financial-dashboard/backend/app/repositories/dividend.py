"""分红记录持久化。"""
from sqlalchemy.orm import Session

from app.models.models import Dividend


class DividendRepository:
    def __init__(self, db: Session):
        self.db = db

    def list(self, market=None) -> list:
        query = self.db.query(Dividend)
        if market:
            return query.filter(Dividend.market == market).order_by(
                Dividend.pay_date.desc(), Dividend.id.desc()
            ).all()
        return query.order_by(Dividend.market, Dividend.pay_date.desc(), Dividend.id.desc()).all()

    def get(self, item_id: int):
        return self.db.query(Dividend).filter(Dividend.id == item_id).first()

    def create(self, **fields) -> Dividend:
        record = Dividend(**fields)
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def update(self, record: Dividend, fields: dict) -> None:
        for key, value in fields.items():
            setattr(record, key, value)
        self.db.commit()

    def delete(self, record: Dividend) -> None:
        self.db.delete(record)
        self.db.commit()
