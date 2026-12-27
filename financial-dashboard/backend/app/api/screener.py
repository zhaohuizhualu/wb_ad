"""股票筛选 API：仅声明 HTTP 契约。"""
import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.screener import ScreenerService

router = APIRouter()


def get_service(db: Session = Depends(get_db)) -> ScreenerService:
    return ScreenerService(db)


@router.get("/screener")
def screen_stocks(
    market: str = Query(..., description="市场：A股/港股/美股"),
    start_year: int = Query(..., description="起始年份"),
    end_year: Optional[int] = Query(None, description="终止年份，空=截止当前"),
    gross_margin_min: Optional[float] = Query(None, description="毛利率均值下限%"),
    net_margin_min: Optional[float] = Query(None, description="净利率均值下限%"),
    revenue_yoy_min: Optional[float] = Query(None, description="营收同比均值下限%"),
    net_profit_yoy_min: Optional[float] = Query(None, description="净利同比均值下限%"),
    roe_min: Optional[float] = Query(None, description="ROE 均值下限%"),
    eps_min: Optional[float] = Query(None, description="每股收益均值下限（元）"),
    ocf_per_share_min: Optional[float] = Query(None, description="每股经营现金流均值下限（元）"),
    dividend_yield_min: Optional[float] = Query(None, description="最新股息率下限%"),
    service: ScreenerService = Depends(get_service),
):
    """按可组合的财务条件筛选股票；所有 *_min 参数均为「下限」语义。"""
    thresholds = {
        "gross_margin": gross_margin_min,
        "net_margin": net_margin_min,
        "revenue_yoy": revenue_yoy_min,
        "net_profit_yoy": net_profit_yoy_min,
        "roe": roe_min,
        "eps": eps_min,
        "ocf_per_share": ocf_per_share_min,
        "dividend_yield": dividend_yield_min,
    }
    return service.screen(
        market=market,
        start_year=start_year,
        end_year=end_year if end_year is not None else datetime.date.today().year,
        thresholds=thresholds,
    )
