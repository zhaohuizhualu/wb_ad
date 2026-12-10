"""核心指标查询用例。"""
from app.repositories.company import CompanyRepository
from app.repositories.metrics import MetricsRepository

QUARTER_LABELS = {
    "q1": "第一季度", "q2": "第二季度",
    "q3": "第三季度", "q4": "第四季度",
    "h1": "上半年", "h2": "下半年",
}


def _annual_row(metric) -> dict:
    return {
        "year": metric.report_year,
        "report_type": metric.report_type,
        "revenue": metric.revenue,
        "gross_profit": metric.gross_profit,
        "net_profit": metric.net_profit,
        "gross_margin": metric.gross_margin,
        "net_margin": metric.net_margin,
        "free_cash_flow": metric.free_cash_flow,
        "revenue_yoy": metric.revenue_yoy,
        "gross_profit_yoy": metric.gross_profit_yoy,
        "net_profit_yoy": metric.net_profit_yoy,
    }


class MetricsService:
    def __init__(self, db):
        self.companies = CompanyRepository(db)
        self.metrics = MetricsRepository(db)

    def annual(self, code=None) -> list:
        """年度指标。code 为空时返回全部公司。"""
        if code:
            company = self.companies.get_by_code(code)
            if company is None:
                return []
            records = self.metrics.annual_for_company_desc(company.id)
        else:
            records = self.metrics.annual_all_desc()
        return [_annual_row(metric) for metric in records]

    def quarterly(self, code: str) -> list:
        """季度/半年度指标，按 label 升序（时间正序）返回。"""
        company = self.companies.get_by_code(code)
        if company is None:
            return []

        records = self.metrics.non_annual_for_company_desc(company.id)
        # 同一批数据里出现 h1/h2 即为半年度披露模式
        is_half_year = any(metric.report_type.startswith("h") for metric in records)

        rows = [
            {
                "label": "{}{}".format(metric.report_year, metric.report_type.upper()),
                "year": metric.report_year,
                "quarter": QUARTER_LABELS.get(metric.report_type, metric.report_type),
                "revenue": metric.revenue,
                "gross_profit": metric.gross_profit,
                "net_profit": metric.net_profit,
                "gross_margin": metric.gross_margin,
                "net_margin": metric.net_margin,
                "period_type": "half_year" if is_half_year else "quarter",
                "revenue_yoy": metric.revenue_yoy,
                "gross_profit_yoy": metric.gross_profit_yoy,
                "net_profit_yoy": metric.net_profit_yoy,
                "revenue_qoq": metric.revenue_qoq,
                "gross_profit_qoq": metric.gross_profit_qoq,
                "net_profit_qoq": metric.net_profit_qoq,
            }
            for metric in records
        ]
        rows.sort(key=lambda row: row["label"])
        return rows
