"""业绩速报持久化。"""
from sqlalchemy.orm import Session

from app.models.models import BusinessUpdate


class BusinessUpdateRepository:
    def __init__(self, db: Session):
        self.db = db

    def for_company(self, company_id: int) -> list:
        return (
            self.db.query(BusinessUpdate)
            .filter(BusinessUpdate.company_id == company_id)
            .order_by(BusinessUpdate.announce_date.desc())
            .all()
        )

    def all(self) -> list:
        return self.db.query(BusinessUpdate).order_by(BusinessUpdate.announce_date.desc()).all()
