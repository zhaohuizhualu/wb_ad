"""公司主数据持久化。"""
from sqlalchemy.orm import Session

from app.models.models import Company


class CompanyRepository:
    def __init__(self, db: Session):
        self.db = db

    def all(self) -> list:
        return self.db.query(Company).all()

    def get_by_code(self, code: str):
        return self.db.query(Company).filter(Company.code == code.upper()).first()

    def create(self, **fields) -> Company:
        company = Company(**fields)
        self.db.add(company)
        self.db.commit()
        self.db.refresh(company)
        return company

    def commit(self) -> None:
        self.db.commit()
