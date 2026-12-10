"""持仓持久化。"""
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.models import PortfolioPosition


class PortfolioRepository:
    def __init__(self, db: Session):
        self.db = db

    # ---- 查询 ----

    def list_all(self) -> list:
        return self.db.query(PortfolioPosition).order_by(PortfolioPosition.id.desc()).all()

    def list_chronological(self) -> list:
        """按建仓顺序返回（YTD/透视盈余的明细顺序依赖它）。"""
        return self.db.query(PortfolioPosition).order_by(PortfolioPosition.id.asc()).all()

    def list_for_summary(self) -> list:
        return (
            self.db.query(PortfolioPosition)
            .order_by(PortfolioPosition.market, PortfolioPosition.id.desc())
            .all()
        )

    def get(self, item_id: int):
        return self.db.query(PortfolioPosition).filter(PortfolioPosition.id == item_id).first()

    def get_by_code(self, code: str):
        return self.db.query(PortfolioPosition).filter(PortfolioPosition.code == code).first()

    # ---- 写入 ----

    def create(self, **fields) -> PortfolioPosition:
        position = PortfolioPosition(**fields)
        self.db.add(position)
        self.db.commit()
        self.db.refresh(position)
        return position

    def update(self, position: PortfolioPosition, fields: dict) -> None:
        for key, value in fields.items():
            setattr(position, key, value)
        # 与旧实现一致：任何字段更新都刷新修改时间
        position.updated_at = func.now()

    def delete(self, position: PortfolioPosition) -> None:
        self.db.delete(position)

    def set_last_price(self, position: PortfolioPosition, price, price_date) -> None:
        position.last_price = price
        position.last_price_date = price_date

    # ---- 事务边界（由 service 决定何时提交）----

    def commit(self) -> None:
        self.db.commit()

    def rollback(self) -> None:
        self.db.rollback()
