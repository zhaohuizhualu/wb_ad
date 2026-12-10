"""已清仓股票 / 期权持久化。"""
from sqlalchemy.orm import Session

from app.models.models import ClosedOption, ClosedStock


class _ClosedRepository:
    model = None

    def __init__(self, db: Session):
        self.db = db

    def get(self, item_id: int):
        return self.db.query(self.model).filter(self.model.id == item_id).first()

    def create(self, **fields):
        record = self.model(**fields)
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def update(self, record, fields: dict) -> None:
        for key, value in fields.items():
            setattr(record, key, value)
        self.db.commit()

    def delete(self, record) -> None:
        self.db.delete(record)
        self.db.commit()


class ClosedStockRepository(_ClosedRepository):
    model = ClosedStock

    def list(self, market=None) -> list:
        query = self.db.query(ClosedStock)
        if market:
            # 指定市场：按卖出日期倒序（与旧实现一致）
            return query.filter(ClosedStock.market == market).order_by(
                ClosedStock.sell_date.desc(), ClosedStock.id.desc()
            ).all()
        return query.order_by(
            ClosedStock.market, ClosedStock.sell_date.desc(), ClosedStock.id.desc()
        ).all()


class ClosedOptionRepository(_ClosedRepository):
    model = ClosedOption

    def list(self, market=None) -> list:
        query = self.db.query(ClosedOption)
        if market:
            return query.filter(ClosedOption.market == market).order_by(
                ClosedOption.close_date.desc(), ClosedOption.id.desc()
            ).all()
        return query.order_by(
            ClosedOption.market, ClosedOption.close_date.desc(), ClosedOption.id.desc()
        ).all()
