"""投资笔记用例编排：字段校验、个股关联归一化与响应组装。"""
from datetime import datetime

from app.domain.errors import InvalidRequestError, NotFoundError
from app.repositories.investment_note import InvestmentNoteRepository

RESPONSE_FIELDS = ("id", "code", "name", "title", "content", "created_at", "updated_at")


def _timestamp(value):
    """统一成 SQLite CURRENT_TIMESTAMP 的字符串形式（YYYY-MM-DD HH:MM:SS）。"""
    if isinstance(value, datetime):
        return value.strftime("%Y-%m-%d %H:%M:%S")
    return value


def _text(value) -> str:
    return str(value or "").strip()


class InvestmentNoteService:
    def __init__(self, db):
        self.repo = InvestmentNoteRepository(db)

    def list(self, code=None) -> list[dict]:
        return [self._to_dict(record) for record in self.repo.list(code)]

    def add(self, data: dict) -> dict:
        title = _text(data.get("title"))
        content = _text(data.get("content"))
        if not title:
            raise InvalidRequestError("笔记标题不能为空")
        if not content:
            raise InvalidRequestError("笔记正文不能为空")
        code = _text(data.get("code")).upper() or None
        name = _text(data.get("name")) or None
        record = self.repo.create(code=code, name=name, title=title, content=content)
        return {"success": True, "id": record.id}

    def update(self, note_id: int, data: dict) -> dict:
        record = self.repo.get(note_id)
        if record is None:
            raise NotFoundError("笔记不存在")
        fields = {}
        if "title" in data:
            title = _text(data["title"])
            if not title:
                raise InvalidRequestError("笔记标题不能为空")
            fields["title"] = title
        if "content" in data:
            content = _text(data["content"])
            if not content:
                raise InvalidRequestError("笔记正文不能为空")
            fields["content"] = content
        if "code" in data:
            fields["code"] = _text(data["code"]).upper() or None
        if "name" in data:
            fields["name"] = _text(data["name"]) or None
        if not fields:
            raise InvalidRequestError("没有要更新的字段")
        fields["updated_at"] = datetime.utcnow()
        self.repo.update(record, fields)
        return {"success": True, "id": note_id}

    def delete(self, note_id: int) -> dict:
        record = self.repo.get(note_id)
        if record is None:
            raise NotFoundError("笔记不存在")
        self.repo.delete(record)
        return {"success": True, "id": note_id}

    @staticmethod
    def _to_dict(record) -> dict:
        item = {field: getattr(record, field) for field in RESPONSE_FIELDS}
        item["created_at"] = _timestamp(item["created_at"])
        item["updated_at"] = _timestamp(item["updated_at"])
        return item
