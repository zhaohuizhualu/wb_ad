from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.models import Company, CoreMetric

router = APIRouter()

QUARTER_LABELS = {
    "q1": "第一季度", "q2": "第二季度",
    "q3": "第三季度", "q4": "第四季度",
    "h1": "上半年", "h2": "下半年",
}


@router.get("/metrics")
def get_metrics(code: str = Query(None), db: Session = Depends(get_db)):
    """年度核心指标。code 为空时返回全部公司。"""
    if code:
        company = db.query(Company).filter(Company.code == code).first()
        if not company:
            return []
        metrics = (
            db.query(CoreMetric)
            .filter(CoreMetric.company_id == company.id, CoreMetric.report_type == "annual")
            .order_by(CoreMetric.report_year.desc())
            .all()
        )
    else:
        metrics = (
            db.query(CoreMetric)
            .filter(CoreMetric.report_type == "annual")
            .order_by(CoreMetric.report_year.desc())
            .all()
        )

    return [
        {
            "year": m.report_year,
            "report_type": m.report_type,
            "revenue": m.revenue,
            "gross_profit": m.gross_profit,
            "net_profit": m.net_profit,
            "gross_margin": m.gross_margin,
            "net_margin": m.net_margin,
            "free_cash_flow": m.free_cash_flow,
            "revenue_yoy": m.revenue_yoy,
            "gross_profit_yoy": m.gross_profit_yoy,
            "net_profit_yoy": m.net_profit_yoy,
        }
        for m in metrics
    ]


@router.get("/metrics/quarterly")
def get_quarterly_metrics(code: str = Query("300750.SZ"), db: Session = Depends(get_db)):
    """季度/半年度核心指标，按时间正序返回。"""
    company = db.query(Company).filter(Company.code == code).first()
    if not company:
        return []

    metrics = (
        db.query(CoreMetric)
        .filter(
            CoreMetric.company_id == company.id,
            CoreMetric.report_type != "annual",
        )
        .order_by(CoreMetric.report_year.desc(), CoreMetric.report_type.desc())
        .all()
    )

    # 同一批数据里出现 h1/h2 即为半年度披露模式
    is_half_year = any(m.report_type.startswith("h") for m in metrics)

    result = [
        {
            "label": "{}{}".format(m.report_year, m.report_type.upper()),
            "year": m.report_year,
            "quarter": QUARTER_LABELS.get(m.report_type, m.report_type),
            "revenue": m.revenue,
            "gross_profit": m.gross_profit,
            "net_profit": m.net_profit,
            "gross_margin": m.gross_margin,
            "net_margin": m.net_margin,
            "period_type": "half_year" if is_half_year else "quarter",
            "revenue_yoy": m.revenue_yoy,
            "gross_profit_yoy": m.gross_profit_yoy,
            "net_profit_yoy": m.net_profit_yoy,
            "revenue_qoq": m.revenue_qoq,
            "gross_profit_qoq": m.gross_profit_qoq,
            "net_profit_qoq": m.net_profit_qoq,
        }
        for m in metrics
    ]

    result.sort(key=lambda x: x["label"])
    return result
