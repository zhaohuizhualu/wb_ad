"""历年股息率 + 分红总额的用例编排。

数据流：公司年度财务年份 → 抓历史分红 → 一份原始记录派生两个口径：
  - 股息率：按报告年度聚合每股派息 / 各年年末收盘价；
  - 分红总额：每股派息 × 每条记录当年总股本（只计实施分配）。
外部抓取集中在 infra，口径计算在 domain/dividend，这里只做编排。
"""
from app.domain.dividend import (
    aggregate_amount_by_year,
    aggregate_dividend_by_year,
    attach_amount_to_series,
    build_yield_series,
)
from app.domain.securities import to_secid
from app.infra import kline, market_data
from app.repositories.company import CompanyRepository
from app.repositories.metrics import MetricsRepository

# 港美股的东财分红接口口径不同（实时股息率也不支持），这里统一不支持。
SUPPORTED_SUFFIXES = (".SH", ".SZ", ".BJ")


def year_end_close(code: str, year: int):
    """取某年年末收盘价（不复权真实价），供测试打桩与上层调用。

    股息率分母必须用不复权价：前复权以当前价倒推历史价，
    大额分红的早年会被算成负数（ADR 0009）。
    """
    price, _ = kline.get_year_end_close(to_secid(code), year, adjust="raw")
    return price


class DividendHistoryService:
    def __init__(self, db):
        self.companies = CompanyRepository(db)
        self.metrics = MetricsRepository(db)

    def history(self, code: str) -> dict:
        company = self.companies.get_by_code(code)
        result = {"code": code, "supported": False, "series": []}
        if company is None:
            return result
        if not code.upper().endswith(SUPPORTED_SUFFIXES):
            return result
        result["supported"] = True

        # 年份范围跟随年度财务数据（旧→新）
        annual = self.metrics.annual_for_company(company.id)
        years = sorted({int(m.report_year) for m in annual if m.report_year})
        if not years:
            return result

        rows = market_data.fetch_dividend_records(code)
        # 同一份抓取派生两个口径：股息率用每股派息，总额用派息×当年股本。
        dividend_by_year = aggregate_dividend_by_year(rows)
        amount_by_year = aggregate_amount_by_year(rows)
        prices = kline.get_year_end_closes(to_secid(code), years, adjust="raw")
        series = build_yield_series(years, dividend_by_year, prices)
        result["series"] = attach_amount_to_series(series, amount_by_year)
        return result
