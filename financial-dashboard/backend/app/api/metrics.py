"""核心指标 API：仅声明 HTTP 契约。"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.metrics import MetricsService

router = APIRouter()


def get_service(db: Session = Depends(get_db)) -> MetricsService:
    return MetricsService(db)


@router.get("/metrics")
def get_metrics(code: str = Query(None), service: MetricsService = Depends(get_service)):
    """年度核心指标。code 为空时返回全部公司。"""
    return service.annual(code)


@router.get("/metrics/quarterly")
def get_quarterly_metrics(
    code: str = Query("300750.SZ"), service: MetricsService = Depends(get_service)
):
    """季度/半年度核心指标，按时间正序返回。"""
    return service.quarterly(code)
