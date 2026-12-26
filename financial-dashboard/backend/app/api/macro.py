"""宏观分析 API：三市场市值 / GDP / 巴菲特指数。"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.infra.worldbank import fetch_buffett_rows
from app.services.macro import MacroService

router = APIRouter()

# 模块级注入点，便于测试替换抓取函数而不触网。
default_fetcher = fetch_buffett_rows


def get_service(db: Session = Depends(get_db)) -> MacroService:
    return MacroService(db, fetcher=default_fetcher)


@router.get("/macro/buffett")
def get_buffett(service: MacroService = Depends(get_service)):
    """美国 / 中国 / 全球历年总市值、GDP 与二者比例（巴菲特指数）。"""
    return service.series()


@router.post("/macro/buffett/refresh")
def refresh_buffett(service: MacroService = Depends(get_service)):
    """从世界银行在线刷新年度快照；失败时保留旧数据。"""
    return service.refresh()
