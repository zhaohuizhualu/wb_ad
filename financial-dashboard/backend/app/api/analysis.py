"""全站财务分析 API：仅声明 HTTP 契约，业务在 services/analysis.py。"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.analysis import AnalysisService

router = APIRouter()


def get_service(db: Session = Depends(get_db)) -> AnalysisService:
    return AnalysisService(db)


@router.get("/analysis/catalog")
def analysis_catalog(
    q: str = Query(""),
    category: str = Query(""),
    status: str = Query(""),
    market: str = Query(""),
    service: AnalysisService = Depends(get_service),
):
    """全站财务指标候选目录，支持搜索、分类/状态/市场筛选与覆盖统计。"""
    return service.catalog(q, category, status, market)


@router.get("/analysis/metric/{key}")
def analysis_metric(
    key: str,
    code: str = Query(""),
    service: AnalysisService = Depends(get_service),
):
    """单个指标的跨公司对比与历年序列；code 非空时只看该公司。"""
    return service.metric_detail(key, code or None)


@router.get("/analysis/company/{code}")
def analysis_company(
    code: str,
    period: str = Query("annual"),
    service: AnalysisService = Depends(get_service),
):
    """某公司的全部可用指标；period=annual（历年）或 quarterly（季度/半年度）。"""
    if period not in ("annual", "quarterly"):
        raise HTTPException(status_code=400, detail="period 仅支持 annual 或 quarterly")
    return service.company_metrics(code, period)


@router.post("/analysis/refresh")
def analysis_refresh(
    code: str = Query(""),
    service: AnalysisService = Depends(get_service),
):
    """抓取并刷新全站（或指定公司）的候选指标值。"""
    return service.refresh(code or None)
