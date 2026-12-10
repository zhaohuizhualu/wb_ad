"""持仓 API：仅负责 HTTP 契约（参数声明、响应返回）。

业务规则在 services/portfolio.py，数据访问在 repositories/portfolio.py。
本文件不应出现 SQL、也不应出现行情抓取逻辑。
"""
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.portfolio import PortfolioService

router = APIRouter()


class PortfolioCreate(BaseModel):
    code: str
    name: str
    market: str
    shares: float
    avg_cost: Optional[float] = None
    fee: Optional[float] = None
    notes: Optional[str] = None


class PortfolioUpdate(BaseModel):
    shares: Optional[float] = None
    avg_cost: Optional[float] = None
    fee: Optional[float] = None
    notes: Optional[str] = None


def get_service(db: Session = Depends(get_db)) -> PortfolioService:
    return PortfolioService(db)


@router.get('/stock-search')
def stock_search(q: str = '', limit: int = 5, service: PortfolioService = Depends(get_service)):
    """股票搜索联想。"""
    return service.search(q, limit)


@router.get('/portfolio')
def list_portfolio(service: PortfolioService = Depends(get_service)):
    return service.list()


@router.post('/portfolio')
def add_portfolio(item: PortfolioCreate, service: PortfolioService = Depends(get_service)):
    return service.add(item.model_dump())


@router.put('/portfolio/{item_id}')
def update_portfolio(
    item_id: int, item: PortfolioUpdate, service: PortfolioService = Depends(get_service)
):
    return service.update(item_id, item.model_dump(exclude_unset=True))


@router.delete('/portfolio/{item_id}')
def delete_portfolio(item_id: int, service: PortfolioService = Depends(get_service)):
    return service.delete(item_id)


@router.post('/portfolio/refresh-prices')
def refresh_portfolio_prices(service: PortfolioService = Depends(get_service)):
    return service.refresh_prices()


@router.get('/portfolio/summary')
def portfolio_summary(service: PortfolioService = Depends(get_service)):
    return service.summary()
