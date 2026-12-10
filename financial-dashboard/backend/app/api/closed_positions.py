"""已清仓股票 / 期权 API：仅声明 HTTP 契约。

计算口径在 domain/pnl.py，编排在 services/closed_positions.py。
"""
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.closed_positions import ClosedPositionService

router = APIRouter()


class ClosedStockCreate(BaseModel):
    code: str
    name: str
    market: str = 'A股'
    buy_date: Optional[str] = None
    sell_date: Optional[str] = None
    shares: float
    buy_price: Optional[float] = None
    sell_price: Optional[float] = None
    fee: Optional[float] = None
    notes: Optional[str] = None


class ClosedStockUpdate(BaseModel):
    code: Optional[str] = None
    name: Optional[str] = None
    market: Optional[str] = None
    buy_date: Optional[str] = None
    sell_date: Optional[str] = None
    shares: Optional[float] = None
    buy_price: Optional[float] = None
    sell_price: Optional[float] = None
    fee: Optional[float] = None
    notes: Optional[str] = None


class ClosedOptionCreate(BaseModel):
    underlying_code: str
    contract_code: str
    market: str = '美股'
    option_type: Optional[str] = None
    direction: Optional[str] = None
    strike_price: Optional[float] = None
    open_date: Optional[str] = None
    close_date: Optional[str] = None
    contracts: float
    multiplier: float = 100
    open_premium: Optional[float] = None
    close_premium: Optional[float] = None
    fee: Optional[float] = None
    notes: Optional[str] = None


class ClosedOptionUpdate(BaseModel):
    underlying_code: Optional[str] = None
    contract_code: Optional[str] = None
    market: Optional[str] = None
    option_type: Optional[str] = None
    direction: Optional[str] = None
    strike_price: Optional[float] = None
    open_date: Optional[str] = None
    close_date: Optional[str] = None
    contracts: Optional[float] = None
    multiplier: Optional[float] = None
    open_premium: Optional[float] = None
    close_premium: Optional[float] = None
    fee: Optional[float] = None
    notes: Optional[str] = None


def get_service(db: Session = Depends(get_db)) -> ClosedPositionService:
    return ClosedPositionService(db)


# ---------- 已清仓股票 ----------

@router.get('/closed-stocks')
def list_closed_stocks(market: Optional[str] = None, service: ClosedPositionService = Depends(get_service)):
    return service.list_stocks(market)


@router.post('/closed-stocks')
def add_closed_stock(item: ClosedStockCreate, service: ClosedPositionService = Depends(get_service)):
    return service.add_stock(item.model_dump())


@router.put('/closed-stocks/{item_id}')
def update_closed_stock(
    item_id: int, item: ClosedStockUpdate, service: ClosedPositionService = Depends(get_service)
):
    return service.update_stock(item_id, item.model_dump(exclude_unset=True))


@router.delete('/closed-stocks/{item_id}')
def delete_closed_stock(item_id: int, service: ClosedPositionService = Depends(get_service)):
    return service.delete_stock(item_id)


# ---------- 已清仓期权 ----------

@router.get('/closed-options')
def list_closed_options(market: Optional[str] = None, service: ClosedPositionService = Depends(get_service)):
    return service.list_options(market)


@router.post('/closed-options')
def add_closed_option(item: ClosedOptionCreate, service: ClosedPositionService = Depends(get_service)):
    return service.add_option(item.model_dump())


@router.put('/closed-options/{item_id}')
def update_closed_option(
    item_id: int, item: ClosedOptionUpdate, service: ClosedPositionService = Depends(get_service)
):
    return service.update_option(item_id, item.model_dump(exclude_unset=True))


@router.delete('/closed-options/{item_id}')
def delete_closed_option(item_id: int, service: ClosedPositionService = Depends(get_service)):
    return service.delete_option(item_id)
