"""账户年度收益 API：仅声明 HTTP 契约。"""
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.account_profit import AccountProfitService

router = APIRouter()


class AccountProfitCreate(BaseModel):
    year: int
    account: str
    profit: float
    currency: str = 'CNY'        # CNY / USD / HKD
    notes: Optional[str] = None


class AccountProfitUpdate(BaseModel):
    year: Optional[int] = None
    account: Optional[str] = None
    profit: Optional[float] = None
    currency: Optional[str] = None
    notes: Optional[str] = None


def get_service(db: Session = Depends(get_db)) -> AccountProfitService:
    return AccountProfitService(db)


@router.get('/account-profits')
def list_profits(year: Optional[int] = None, service: AccountProfitService = Depends(get_service)):
    """账户收益表：按年度倒序，附各币种折人民币金额与人民币合计。"""
    return service.list(year)


@router.post('/account-profits')
def add_profit(item: AccountProfitCreate, service: AccountProfitService = Depends(get_service)):
    return service.add(item.model_dump())


@router.put('/account-profits/{item_id}')
def update_profit(
    item_id: int, item: AccountProfitUpdate, service: AccountProfitService = Depends(get_service)
):
    return service.update(item_id, item.model_dump(exclude_unset=True))


@router.delete('/account-profits/{item_id}')
def delete_profit(item_id: int, service: AccountProfitService = Depends(get_service)):
    return service.delete(item_id)
