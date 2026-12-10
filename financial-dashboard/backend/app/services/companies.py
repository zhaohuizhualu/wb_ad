"""公司主数据用例：列表、添加（含自动补全市场/币种并触发首次同步）。"""
from loguru import logger

from app.domain.errors import ConflictError, DomainError, InternalError, InvalidRequestError
from app.domain.securities import detect_currency, detect_market, normalize_code
from app.infra import market_data
from app.repositories.company import CompanyRepository
from app.services.company_data import sync_company_data

RESPONSE_FIELDS = ("id", "code", "name", "exchange", "logo_url", "currency")


def _to_dict(company) -> dict:
    item = {field: getattr(company, field) for field in RESPONSE_FIELDS}
    item["currency"] = company.currency or "CNY"   # 历史数据可能为空
    return item


class CompanyService:
    def __init__(self, db):
        self.repo = CompanyRepository(db)

    def list(self) -> list:
        return [_to_dict(company) for company in self.repo.all()]

    def add(self, code: str, name: str) -> dict:
        """新增公司并立即抓取一次财报。

        抓取失败不影响公司创建（由 sync_company_data 内部兜底），
        这与原实现一致：用户先把标的加进来，数据可以稍后再补。
        """
        try:
            full_code = normalize_code(code)
            if self.repo.get_by_code(full_code):
                raise ConflictError(f"公司 {full_code} 已存在")

            resolved_name = (name or "").strip()
            if not resolved_name:
                found_name, found = market_data.search_stock_name(full_code)
                if not found:
                    raise InvalidRequestError(
                        f"无法获取 {full_code} 的股票名称，请手动填写"
                    )
                resolved_name = found_name

            company = self.repo.create(
                code=full_code,
                name=resolved_name,
                exchange=detect_market(full_code),
                currency=detect_currency(full_code),
            )

            sync_company_data({
                "code": full_code,
                "name": resolved_name,
                "logo_url": None,
                "currency": company.currency,
            })

            return {
                "success": True,
                "id": company.id,
                "code": full_code,
                "name": resolved_name,
                "message": f"{resolved_name}({full_code}) 添加成功",
            }
        except DomainError:
            raise
        except Exception as e:
            logger.error("添加公司失败: {}", e)
            raise InternalError(str(e))
