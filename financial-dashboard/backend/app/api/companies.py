"""公司 API：仅声明 HTTP 契约。"""
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.companies import CompanyService

router = APIRouter()


class CompanyCreate(BaseModel):
    code: str
    name: str = ''


def get_service(db: Session = Depends(get_db)) -> CompanyService:
    return CompanyService(db)


@router.get("/companies")
def get_companies(service: CompanyService = Depends(get_service)):
    return service.list()


@router.post("/companies")
def add_company(item: CompanyCreate, service: CompanyService = Depends(get_service)):
    """添加新公司并自动抓取财务数据。"""
    return service.add(item.code, item.name)
