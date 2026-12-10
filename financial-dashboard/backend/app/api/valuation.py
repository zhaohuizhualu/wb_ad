"""估值 / 指数对比 / 透视盈余 API：仅声明 HTTP 契约。

聚合逻辑在 services/valuation.py，外部抓取在 infra/*，数据访问在 repositories/*。
本文件不应出现业务计算，也不应出现 SQL。
"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.valuation import ValuationService

router = APIRouter()


def get_service(db: Session = Depends(get_db)) -> ValuationService:
    return ValuationService(db)


@router.get("/valuation")
def get_valuation(code: str = Query(...), service: ValuationService = Depends(get_service)):
    """公司详情页：估值快照 + 近十年质量指标（双货币口径）。"""
    return service.snapshot(code)


@router.get("/portfolio/ytd-compare")
def portfolio_ytd_compare(service: ValuationService = Depends(get_service)):
    """我的持仓 vs 三大指数的年度（YTD）收益率对比。"""
    return service.ytd_compare()


@router.get("/portfolio/look-through")
def portfolio_look_through(service: ValuationService = Depends(get_service)):
    """透视盈余：每个持仓归属我的净利润 + EPS 增速 vs 股价表现。"""
    return service.look_through()
