import json

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.models import BusinessUpdate, Company

router = APIRouter()


@router.get("/business-updates")
def get_business_updates(code: str = Query(None), db: Session = Depends(get_db)):
    """业绩速报（港股自愿性公告）。code 为空时返回全部。"""
    if code:
        company = db.query(Company).filter(Company.code == code).first()
        if not company:
            return []
        updates = (
            db.query(BusinessUpdate)
            .filter(BusinessUpdate.company_id == company.id)
            .order_by(BusinessUpdate.announce_date.desc())
            .all()
        )
    else:
        updates = db.query(BusinessUpdate).order_by(BusinessUpdate.announce_date.desc()).all()

    return [
        {
            "id": u.id,
            "company_id": u.company_id,
            "report_year": u.report_year,
            "report_period": u.report_period,
            "announce_date": u.announce_date,
            "title": u.title,
            "summary": u.summary,
            "revenue_yoy_min": u.revenue_yoy_min,
            "revenue_yoy_max": u.revenue_yoy_max,
            "regions": json.loads(u.regions) if u.regions else [],
            "channels": json.loads(u.channels) if u.channels else [],
            "source": u.source,
        }
        for u in updates
    ]
