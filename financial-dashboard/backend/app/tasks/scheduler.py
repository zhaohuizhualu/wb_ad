"""定时任务。

本模块只做「注册与触发」：什么时候跑、跑哪个用例。
业务实现一律在 services/，因此这里不出现 SQL、不 import 任何 api 模块
（避免 tasks -> api 的反向依赖）。
"""
import threading

import pytz
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger
from loguru import logger

from app.core.config import settings
from app.core.database import SessionLocal
from app.services.analysis import AnalysisService
from app.services.company_data import sync_target_companies
from app.services.news import NewsService
from app.services.valuation import ValuationService

scheduler = BackgroundScheduler(timezone=pytz.timezone(settings.TZ))


def warm_ytd_cache() -> None:
    """预热 YTD 对比缓存。

    指数 K 线抓取慢（数十秒），放后台线程避免阻塞启动与请求。
    """
    def _warm():
        db = SessionLocal()
        try:
            result = ValuationService(db).ytd_compare()
            ready = sum(1 for v in result.get("indexes", {}).values() if v is not None)
            logger.info("YTD 缓存预热完成：指数 {}/{}", ready, len(result.get("indexes", {})))
        except Exception as e:
            logger.warning("YTD 缓存预热失败: {}", e)
        finally:
            db.close()

    threading.Thread(target=_warm, daemon=True).start()


def _refresh_news() -> None:
    """周期抓取金融资讯；失败只记日志，不影响其他定时任务。"""
    db = SessionLocal()
    try:
        result = NewsService(db).refresh()
        logger.info("金融资讯刷新完成：新增 {} 条，来源 {} 个", result["inserted"], result["sources"])
    except Exception as e:
        logger.warning("金融资讯刷新失败: {}", e)
    finally:
        db.close()


def _refresh_analysis_metrics() -> None:
    """刷新全站候选财务指标值；失败只记日志，不影响其他定时任务。"""
    db = SessionLocal()
    try:
        result = AnalysisService(db).refresh()
        logger.info(
            "全站财务指标刷新完成：公司 {} 家，指标值 {} 条，失败 {}",
            result["companies"], result["values"], result["failed"],
        )
    except Exception as e:
        logger.warning("全站财务指标刷新失败: {}", e)
    finally:
        db.close()


def start_scheduler() -> None:
    scheduler.add_job(
        sync_target_companies,
        CronTrigger(hour=settings.UPDATE_HOUR, minute=settings.UPDATE_MINUTE),
        id="daily_financial_update",
        replace_existing=True,
    )
    # 每天收盘后刷新 YTD 缓存（指数当前点位变了）
    scheduler.add_job(
        warm_ytd_cache,
        CronTrigger(hour=16, minute=10),
        id="daily_ytd_warmup",
        replace_existing=True,
    )
    # 全站候选财务指标：每日在财报同步之后刷新
    scheduler.add_job(
        _refresh_analysis_metrics,
        CronTrigger(hour=settings.UPDATE_HOUR, minute=min(settings.UPDATE_MINUTE + 10, 59)),
        id="daily_analysis_metrics_refresh",
        replace_existing=True,
    )
    # 金融资讯：每 2 小时刷新一次订阅源与关键词搜索
    scheduler.add_job(
        _refresh_news,
        IntervalTrigger(hours=2),
        id="news_refresh",
        replace_existing=True,
    )
    scheduler.start()
    logger.info(
        "定时任务已启动，每日 {:02d}:{:02d} 更新数据", settings.UPDATE_HOUR, settings.UPDATE_MINUTE
    )
    # 启动时立即在后台预热 YTD 缓存与同步公司财报，不阻塞 API 就绪
    warm_ytd_cache()
    threading.Thread(target=sync_target_companies, daemon=True).start()
    threading.Thread(target=_refresh_analysis_metrics, daemon=True).start()
