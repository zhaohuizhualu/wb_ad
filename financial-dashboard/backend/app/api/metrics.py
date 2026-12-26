"""核心指标 API：仅声明 HTTP 契约。"""
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.metric_catalog import MetricCatalogService
from app.services.metrics import MetricsService

router = APIRouter()


class MetricSelectionUpdate(BaseModel):
    selected: list[str]


def get_service(db: Session = Depends(get_db)) -> MetricsService:
    return MetricsService(db)


def get_catalog_service(db: Session = Depends(get_db)) -> MetricCatalogService:
    return MetricCatalogService(db)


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


@router.get("/metric-catalog")
def get_metric_catalog(service: MetricCatalogService = Depends(get_catalog_service)):
    """全部指标目录：标配指标与可选扩展指标的统一登记表。"""
    return service.catalog()


@router.get("/companies/{code}/metric-selection")
def get_metric_selection(
    code: str, service: MetricCatalogService = Depends(get_catalog_service)
):
    """某公司的指标配置：标配、可加载扩展指标与当前已选。"""
    return service.selection(code)


@router.put("/companies/{code}/metric-selection")
def update_metric_selection(
    code: str,
    item: MetricSelectionUpdate,
    service: MetricCatalogService = Depends(get_catalog_service),
):
    """保存某公司要加载的扩展指标（整体替换）。"""
    return service.update_selection(code, item.selected)
