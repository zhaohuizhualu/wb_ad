"""业绩速报 API：仅声明 HTTP 契约。"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.business_updates import BusinessUpdateService

router = APIRouter()


def get_service(db: Session = Depends(get_db)) -> BusinessUpdateService:
    return BusinessUpdateService(db)


@router.get("/business-updates")
def get_business_updates(
    code: str = Query(None), service: BusinessUpdateService = Depends(get_service)
):
    """业绩速报（港股自愿性公告）。code 为空时返回全部。"""
    return service.list(code)
