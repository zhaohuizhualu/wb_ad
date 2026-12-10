"""数据刷新 API：触发单公司同步并回传统计。"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.repositories.company import CompanyRepository
from app.repositories.metrics import MetricsRepository
from app.services.company_data import sync_company_data

router = APIRouter()


@router.post("/data-refresh/{code}")
def refresh_company_data(code: str, db: Session = Depends(get_db)):
    """手动触发指定公司的财务数据更新。"""
    company = CompanyRepository(db).get_by_code(code)
    if company is None:
        raise HTTPException(status_code=404, detail=f"公司 {code} 未找到")

    sync_company_data({
        "code": company.code,
        "name": company.name,
        "logo_url": company.logo_url,
        "currency": company.currency,
    })

    metrics = MetricsRepository(db)
    annual = metrics.annual_for_company(company.id)
    quarterly = metrics.non_annual_for_company(company.id)

    return {
        "success": True,
        "message": f"{company.name}({code}) 数据更新成功",
        "annual_records": len(annual),
        "quarter_records": len(quarterly),
    }
