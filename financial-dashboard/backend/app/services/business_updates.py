"""业绩速报查询用例。"""
import json

from app.repositories.business_update import BusinessUpdateRepository
from app.repositories.company import CompanyRepository


def _to_dict(update) -> dict:
    return {
        "id": update.id,
        "company_id": update.company_id,
        "report_year": update.report_year,
        "report_period": update.report_period,
        "announce_date": update.announce_date,
        "title": update.title,
        "summary": update.summary,
        "revenue_yoy_min": update.revenue_yoy_min,
        "revenue_yoy_max": update.revenue_yoy_max,
        # 分区域/分渠道以 JSON 字符串落库，出口统一转成数组
        "regions": json.loads(update.regions) if update.regions else [],
        "channels": json.loads(update.channels) if update.channels else [],
        "source": update.source,
    }


class BusinessUpdateService:
    def __init__(self, db):
        self.companies = CompanyRepository(db)
        self.updates = BusinessUpdateRepository(db)

    def list(self, code=None) -> list:
        if code:
            company = self.companies.get_by_code(code)
            if company is None:
                return []
            records = self.updates.for_company(company.id)
        else:
            records = self.updates.all()
        return [_to_dict(record) for record in records]
