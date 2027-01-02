"""公司财务数据同步用例。

从东财抓取财报 → 计算核心指标 → 落库（含同比/环比、旧数据清理）。

注意副作用约定：**本用例内部吞掉异常并记录日志**，不向上抛。
调用方（添加公司、手动刷新、定时任务）都依赖「失败不阻断主流程」——
新增公司时即便抓取失败，公司记录也应保留。
"""
from loguru import logger

from app.core.config import settings
from app.core.database import SessionLocal
from app.domain.metrics import growth_rate
from app.repositories.company import CompanyRepository
from app.repositories.metrics import MetricsRepository
from app.infra.financials import EastMoneyFetcher

# 季度环比的上一个周期；q1 的环比对应去年 q4
_QUARTER_ORDER = ["q1", "q2", "q3", "q4", "h1", "h2"]


def _derived_fields(metric: dict, index: dict, is_quarterly: bool) -> dict:
    """按同类型去年数据算同比，按同年前一周期算环比。"""
    year = metric["report_year"]
    report_type = metric["report_type"]
    previous_year = index.get((year - 1, report_type))

    previous_quarter = None
    if is_quarterly and report_type in _QUARTER_ORDER:
        if report_type == "h1":
            previous_quarter = index.get((year - 1, "h2"))
        else:
            position = _QUARTER_ORDER.index(report_type)
            if position > 0:
                previous_quarter = index.get((year, _QUARTER_ORDER[position - 1]))
            else:
                previous_quarter = index.get((year - 1, "q4"))

    def yoy(field):
        return growth_rate(metric.get(field), previous_year.get(field)) if previous_year else None

    def qoq(field):
        return growth_rate(metric.get(field), previous_quarter.get(field)) if previous_quarter else None

    return {
        "revenue_yoy": yoy("revenue"),
        "gross_profit_yoy": yoy("gross_profit"),
        "net_profit_yoy": yoy("net_profit"),
        "revenue_qoq": qoq("revenue"),
        "gross_profit_qoq": qoq("gross_profit"),
        "net_profit_qoq": qoq("net_profit"),
    }


def save_metrics(metrics_repo: MetricsRepository, company_id: int, metrics: list, is_quarterly=False):
    """写入指标（存在则更新，不存在则新增），并补算同比/环比。"""
    index = {(m["report_year"], m["report_type"]): m for m in metrics}

    for metric in metrics:
        metric.update(_derived_fields(metric, index, is_quarterly))

        existing = metrics_repo.find(company_id, metric["report_year"], metric["report_type"])
        if existing:
            for key, value in metric.items():
                if key not in ("report_year", "report_type", "label", "quarter", "period_type"):
                    setattr(existing, key, value)
        else:
            fields = {k: v for k, v in metric.items()
                      if k not in ("label", "quarter", "period_type")}
            fields["company_id"] = company_id
            metrics_repo.add(fields)

    metrics_repo.commit()


def _quarterly_rows(fetcher: EastMoneyFetcher, financial_data: dict) -> list:
    """把 fetcher 的季度/半年度结果归一成入库结构。"""
    rows = []
    for item in fetcher.get_quarterly_metrics(financial_data):
        label = item.get("label", "")
        if "Q" in label:
            report_type = "q" + label.split("Q")[1]
        elif "H" in label:
            report_type = "h" + label.split("H")[1]
        else:
            continue
        rows.append({
            "report_year": int(label[:4]),
            "report_type": report_type,
            "revenue": item.get("revenue"),
            "gross_profit": item.get("gross_profit"),
            "net_profit": item.get("net_profit"),
            "gross_margin": item.get("gross_margin"),
            "net_margin": item.get("net_margin"),
            "free_cash_flow": item.get("free_cash_flow"),
        })
    return rows


def sync_company_data(target: dict) -> None:
    """抓取并写入单个公司的年度 + 季度指标。失败只记日志。"""
    code = target["code"]
    name = target["name"]
    db = SessionLocal()
    try:
        companies = CompanyRepository(db)
        metrics_repo = MetricsRepository(db)

        company = companies.get_by_code(code)
        if company is None:
            company = companies.create(
                code=code,
                name=name,
                logo_url=target.get("logo_url"),
                currency=target.get("currency", "CNY"),
            )
        else:
            company.name = name
            if target.get("logo_url"):
                company.logo_url = target["logo_url"]
            if target.get("currency"):
                company.currency = target["currency"]
            companies.commit()

        fetcher = EastMoneyFetcher()
        financial_data = fetcher.get_financial_data(code)

        # 1. 年度数据
        annual_metrics = fetcher.calculate_core_metrics(financial_data)
        if annual_metrics:
            save_metrics(metrics_repo, company.id, annual_metrics, is_quarterly=False)
            metrics_repo.delete_annual_except(
                company.id, [m["report_year"] for m in annual_metrics]
            )
            metrics_repo.commit()
            logger.info("{}({}) 年度数据更新完成，共 {} 条", name, code, len(annual_metrics))
        else:
            logger.warning("{}({}) 未获取到年度财务数据", name, code)

        # 2. 季度 / 半年度数据
        quarterly = _quarterly_rows(fetcher, financial_data)
        if quarterly:
            save_metrics(metrics_repo, company.id, quarterly, is_quarterly=True)
            valid = {(m["report_year"], m["report_type"]) for m in quarterly}
            stale = [
                m for m in metrics_repo.non_annual_for_company(company.id)
                if (m.report_year, m.report_type) not in valid
            ]
            if stale:
                metrics_repo.delete(stale)
                metrics_repo.commit()
            logger.info("{}({}) 季度数据更新完成，共 {} 条", name, code, len(quarterly))
        else:
            logger.warning("{}({}) 未获取到季度财务数据", name, code)

        detected_currency = financial_data.get("currency")
        if detected_currency and company.currency != detected_currency:
            company.currency = detected_currency
            companies.commit()

    except Exception as e:
        logger.error("{}({}) 更新财务数据失败: {}", name, code, e)
        db.rollback()
    finally:
        db.close()


def sync_target_companies() -> None:
    """按配置列表全量同步（定时任务入口）。"""
    logger.info("开始更新财务数据...")
    for target in settings.TARGET_COMPANIES:
        sync_company_data(target)
    logger.info("全部公司财务数据更新完成")
