"""账户年度收益持久化。"""
from sqlalchemy.orm import Session

from app.models.models import AccountProfit


class AccountProfitRepository:
    def __init__(self, db: Session):
        self.db = db

    def list(self, year=None) -> list:
        query = self.db.query(AccountProfit)
        if year:
            query = query.filter(AccountProfit.year == year)
        return query.order_by(
            AccountProfit.year.desc(), AccountProfit.id.desc()
        ).all()

    def get(self, item_id: int):
        return self.db.query(AccountProfit).filter(AccountProfit.id == item_id).first()

    def create(self, **fields) -> AccountProfit:
        record = AccountProfit(**fields)
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def update(self, record: AccountProfit, fields: dict) -> None:
        for key, value in fields.items():
            setattr(record, key, value)
        self.db.commit()

    def delete(self, record: AccountProfit) -> None:
        self.db.delete(record)
        self.db.commit()
