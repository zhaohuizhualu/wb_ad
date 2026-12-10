"""投资决策日志 API：仅声明 HTTP 契约。"""
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.decision_logs import DecisionLogService

router = APIRouter()


class DecisionLogCreate(BaseModel):
    code: str
    name: str
    action: str = '买入'          # 买入 / 加仓 / 减仓 / 清仓 / 观察 / 复盘
    log_date: str
    thesis: Optional[str] = None        # 买入理由（生意模式一句话）
    valuation: Optional[str] = None     # 我的估值（毛估估）
    sell_condition: Optional[str] = None  # 卖出条件
    review: Optional[str] = None        # 复盘 / 对照检查


class DecisionLogUpdate(BaseModel):
    action: Optional[str] = None
    log_date: Optional[str] = None
    thesis: Optional[str] = None
    valuation: Optional[str] = None
    sell_condition: Optional[str] = None
    review: Optional[str] = None


def get_service(db: Session = Depends(get_db)) -> DecisionLogService:
    return DecisionLogService(db)


@router.get('/decision-logs')
def list_logs(code: str = None, service: DecisionLogService = Depends(get_service)):
    return service.list(code)


@router.post('/decision-logs')
def add_log(item: DecisionLogCreate, service: DecisionLogService = Depends(get_service)):
    return service.add(item.model_dump())


@router.put('/decision-logs/{log_id}')
def update_log(
    log_id: int, item: DecisionLogUpdate, service: DecisionLogService = Depends(get_service)
):
    return service.update(log_id, item.model_dump(exclude_unset=True))


@router.delete('/decision-logs/{log_id}')
def delete_log(log_id: int, service: DecisionLogService = Depends(get_service)):
    return service.delete(log_id)
