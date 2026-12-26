"""统一指标目录与公司扩展指标选择用例。"""
from app.domain.errors import InvalidRequestError, NotFoundError
from app.domain.metric_catalog import (
    all_metrics,
    available_optional_metrics,
    default_metrics,
    normalize_selection,
)
from app.repositories.company import CompanyRepository
from app.repositories.metric_selection import MetricSelectionRepository


class MetricCatalogService:
    def __init__(self, db):
        self.companies = CompanyRepository(db)
        self.selections = MetricSelectionRepository(db)

    def catalog(self) -> list:
        return all_metrics()

    def selection(self, code: str) -> dict:
        company = self._company(code)
        return self._response(company.code, self._selected(company.code))

    def update_selection(self, code: str, keys: list) -> dict:
        company = self._company(code)
        selected, invalid = normalize_selection(company.code, keys)
        if invalid:
            raise InvalidRequestError(
                "存在不可用或未知的指标: " + ", ".join(str(key) for key in invalid)
            )
        self.selections.replace(company.code, selected)
        return self._response(company.code, selected)

    def _company(self, code: str):
        company = self.companies.get_by_code(code)
        if company is None:
            raise NotFoundError("公司不存在")
        return company

    def _selected(self, code: str) -> list:
        # 读侧也按当前目录/市场过滤，目录调整后不会把失效 key 发给前端。
        valid, _ = normalize_selection(code, self.selections.list_keys(code))
        return valid

    def _response(self, code: str, selected: list) -> dict:
        return {
            "code": code.upper(),
            "default_metrics": default_metrics(),
            "optional_metrics": available_optional_metrics(code),
            "selected": selected,
        }
