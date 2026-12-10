"""投资决策日志用例编排。"""
from datetime import datetime

from app.domain.errors import InvalidRequestError, NotFoundError
from app.repositories.decision_log import DecisionLogRepository

RESPONSE_FIELDS = (
    "id", "code", "name", "action", "log_date",
    "thesis", "valuation", "sell_condition", "review",
    "created_at", "updated_at",
)


def _timestamp(value):
    """统一成 SQLite CURRENT_TIMESTAMP 的字符串形式。

    前端与历史数据都按 "YYYY-MM-DD HH:MM:SS" 解析；ORM 的 DateTime 会
    序列化成带 T 的 ISO 串，属于对外契约变化，这里显式抹平。
    """
    if isinstance(value, datetime):
        return value.strftime("%Y-%m-%d %H:%M:%S")
    return value


def _to_dict(record) -> dict:
    item = {field: getattr(record, field) for field in RESPONSE_FIELDS}
    item["created_at"] = _timestamp(item["created_at"])
    item["updated_at"] = _timestamp(item["updated_at"])
    return item


class DecisionLogService:
    def __init__(self, db):
        self.repo = DecisionLogRepository(db)

    def list(self, code=None) -> list:
        return [_to_dict(record) for record in self.repo.list(code)]

    def add(self, data: dict) -> dict:
        record = self.repo.create(
            code=data["code"].upper(),
            name=data["name"],
            action=data.get("action", "买入"),
            log_date=data["log_date"],
            thesis=data.get("thesis"),
            valuation=data.get("valuation"),
            sell_condition=data.get("sell_condition"),
            review=data.get("review"),
        )
        return {"success": True, "id": record.id}

    def update(self, log_id: int, data: dict) -> dict:
        record = self.repo.get(log_id)
        if record is None:
            raise NotFoundError("日志不存在")
        fields = {key: value for key, value in data.items() if value is not None}
        if not fields:
            raise InvalidRequestError("没有要更新的字段")
        self.repo.update(record, fields)
        return {"success": True, "id": log_id}

    def delete(self, log_id: int) -> dict:
        record = self.repo.get(log_id)
        if record is None:
            raise NotFoundError("日志不存在")
        self.repo.delete(record)
        return {"success": True, "id": log_id}
