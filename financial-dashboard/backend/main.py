from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from loguru import logger

from app.core.database import ensure_schema
from app.core.config import settings
from app.domain.errors import DomainError
from app.api import companies, metrics, business_updates, data_refresh, portfolio, closed_positions, screener, valuation, decision_logs, dividends, news, investment_notes, macro, analysis, account_profit
from app.tasks.scheduler import start_scheduler

ensure_schema()

app = FastAPI(title="Financial Dashboard API", version="1.0.0")


@app.exception_handler(DomainError)
def handle_domain_error(request, exc: DomainError):
    """把领域错误统一映射为 HTTP 响应。

    service 层因此不需要 import FastAPI，也不会被 HTTP 细节污染；
    对外错误体保持 {"detail": "..."} 形状不变。
    """
    return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(companies.router, prefix=settings.API_PREFIX)
app.include_router(business_updates.router, prefix=settings.API_PREFIX)
app.include_router(data_refresh.router, prefix=settings.API_PREFIX)
app.include_router(portfolio.router, prefix=settings.API_PREFIX)
app.include_router(metrics.router, prefix=settings.API_PREFIX)
app.include_router(closed_positions.router, prefix=settings.API_PREFIX)
app.include_router(screener.router, prefix=settings.API_PREFIX)
app.include_router(valuation.router, prefix=settings.API_PREFIX)
app.include_router(decision_logs.router, prefix=settings.API_PREFIX)
app.include_router(dividends.router, prefix=settings.API_PREFIX)
app.include_router(news.router, prefix=settings.API_PREFIX)
app.include_router(investment_notes.router, prefix=settings.API_PREFIX)
app.include_router(macro.router, prefix=settings.API_PREFIX)
app.include_router(analysis.router, prefix=settings.API_PREFIX)
app.include_router(account_profit.router, prefix=settings.API_PREFIX)

@app.on_event("startup")
def startup_event():
    logger.info("启动定时任务...")
    try:
        start_scheduler()
    except Exception as e:
        logger.error(e)

@app.get("/")
def root():
    return {"message": "Financial Dashboard API", "status": "running"}

@app.get("/health")
def health():
    return {"status": "ok"}
