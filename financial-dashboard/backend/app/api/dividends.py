"""分红 API：仅声明 HTTP 契约。"""
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.dividends import DividendService

router = APIRouter()


class DividendCreate(BaseModel):
    code: str
    name: str
    market: str = 'A股'
    shares: float
    dividend_per_share: Optional[float] = None
    pay_date: Optional[str] = None
    notes: Optional[str] = None


class DividendUpdate(BaseModel):
    code: Optional[str] = None
    name: Optional[str] = None
    market: Optional[str] = None
    shares: Optional[float] = None
    dividend_per_share: Optional[float] = None
    pay_date: Optional[str] = None
    notes: Optional[str] = None


def get_service(db: Session = Depends(get_db)) -> DividendService:
    return DividendService(db)


@router.get('/dividends')
def list_dividends(market: Optional[str] = None, service: DividendService = Depends(get_service)):
    return service.list(market)


@router.post('/dividends')
def add_dividend(item: DividendCreate, service: DividendService = Depends(get_service)):
    return service.add(item.model_dump())


@router.put('/dividends/{item_id}')
def update_dividend(
    item_id: int, item: DividendUpdate, service: DividendService = Depends(get_service)
):
    return service.update(item_id, item.model_dump(exclude_unset=True))


@router.delete('/dividends/{item_id}')
def delete_dividend(item_id: int, service: DividendService = Depends(get_service)):
    return service.delete(item_id)
