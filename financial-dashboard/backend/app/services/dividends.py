"""分红用例编排。"""
from app.domain.errors import InvalidRequestError, NotFoundError
from app.domain.pnl import dividend_total
from app.repositories.dividend import DividendRepository

RESPONSE_FIELDS = ("id", "code", "name", "market", "shares", "dividend_per_share", "pay_date", "notes")


def _to_dict(record) -> dict:
    item = {field: getattr(record, field) for field in RESPONSE_FIELDS}
    item["total"] = dividend_total(item["shares"], item["dividend_per_share"])
    return item


class DividendService:
    def __init__(self, db):
        self.repo = DividendRepository(db)

    def list(self, market=None) -> list:
        return [_to_dict(record) for record in self.repo.list(market)]

    def add(self, data: dict) -> dict:
        record = self.repo.create(**data)
        return {"success": True, "id": record.id}

    def update(self, item_id: int, data: dict) -> dict:
        record = self.repo.get(item_id)
        if record is None:
            raise NotFoundError("记录不存在")
        fields = {key: value for key, value in data.items() if value is not None}
        if not fields:
            raise InvalidRequestError("没有要更新的字段")
        self.repo.update(record, fields)
        return {"success": True, "id": item_id}

    def delete(self, item_id: int) -> dict:
        record = self.repo.get(item_id)
        if record is None:
            raise NotFoundError("记录不存在")
        self.repo.delete(record)
        return {"success": True, "id": item_id}
