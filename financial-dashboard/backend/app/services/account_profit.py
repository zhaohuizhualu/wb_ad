"""账户年度收益用例编排。

列表响应附带「按实时汇率折算的人民币金额」与「全部记录的人民币合计」，
换算统一走 services/fx——与持仓/清仓/股息的折算口径保持同源，
避免四个区块各自抓汇率导致合计对不上。
"""
from app.domain.errors import InvalidRequestError, NotFoundError
from app.repositories.account_profit import AccountProfitRepository
from app.services.fx import get_exchange_rates

SUPPORTED_CURRENCIES = ("CNY", "USD", "HKD")

RESPONSE_FIELDS = ("id", "year", "account", "profit", "currency", "notes")


def _to_dict(record, rates: dict) -> dict:
    item = {field: getattr(record, field) for field in RESPONSE_FIELDS}
    rate = rates.get(record.currency, None)
    # 汇率缺失时宁可给 None（前端显示 -）也不按 1.0 猜——
    # USD 按 1.0 折算会把合计错一个量级。
    item["profit_cny"] = (
        round(record.profit * rate, 2) if rate is not None else None
    )
    return item


class AccountProfitService:
    def __init__(self, db):
        self.repo = AccountProfitRepository(db)

    def list(self, year=None) -> dict:
        rates = get_exchange_rates()
        items = [_to_dict(record, rates) for record in self.repo.list(year)]
        total_cny = sum(
            item["profit_cny"] for item in items if item["profit_cny"] is not None
        )
        return {
            "items": items,
            "total_cny": round(total_cny, 2),
            "rates": rates,
        }

    def add(self, data: dict) -> dict:
        record = self.repo.create(
            year=self._validated_year(data["year"]),
            account=data["account"],
            profit=data["profit"],
            currency=self._validated_currency(data.get("currency", "CNY")),
            notes=data.get("notes"),
        )
        return {"success": True, "id": record.id}

    def update(self, item_id: int, data: dict) -> dict:
        record = self.repo.get(item_id)
        if record is None:
            raise NotFoundError("记录不存在")
        fields = {key: value for key, value in data.items() if value is not None}
        if not fields:
            raise InvalidRequestError("没有要更新的字段")
        if "year" in fields:
            fields["year"] = self._validated_year(fields["year"])
        if "currency" in fields:
            fields["currency"] = self._validated_currency(fields["currency"])
        self.repo.update(record, fields)
        return {"success": True, "id": item_id}

    def delete(self, item_id: int) -> dict:
        record = self.repo.get(item_id)
        if record is None:
            raise NotFoundError("记录不存在")
        self.repo.delete(record)
        return {"success": True, "id": item_id}

    @staticmethod
    def _validated_year(year) -> int:
        """年度只接受 1990~2100 的整数；字符串数字也收（表单输入友好）。"""
        try:
            value = int(year)
        except (TypeError, ValueError):
            raise InvalidRequestError("年度必须是整数")
        if not 1990 <= value <= 2100:
            raise InvalidRequestError("年度超出合理范围（1990-2100）")
        return value

    @staticmethod
    def _validated_currency(currency) -> str:
        value = (currency or "").upper()
        if value not in SUPPORTED_CURRENCIES:
            raise InvalidRequestError(
                "币种仅支持 CNY / USD / HKD，收到: %s" % currency
            )
        return value
