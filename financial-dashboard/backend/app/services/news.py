"""金融资讯用例编排：来源管理 + 双引擎抓取 + 去重入库。"""
from app.domain.errors import InvalidRequestError, NotFoundError
from app.domain.news import VALID_KINDS, normalize_item, sort_items, unique_items
from app.infra.news_sources import fetch_rss, search_serper, serper_api_key
from app.repositories.news import NewsRepository

SOURCE_FIELDS = ("id", "name", "kind", "rss_url", "enabled", "last_fetched_at", "created_at")
ITEM_FIELDS = ("id", "source_id", "title", "url", "summary", "published_at", "fetched_at")


def fetch_for_source(source) -> list[dict]:
    """按来源配置抓取：RSS 优先，再补 Serper 全网搜索。"""
    rows = []
    if source.rss_url:
        rows.extend(fetch_rss(source.rss_url))
    rows.extend(search_serper(source.name, serper_api_key()))
    return sort_items(unique_items(
        normalize_item(row, source.id) for row in rows if row.get("title") and row.get("url")
    ))


class NewsService:
    def __init__(self, db):
        self.repo = NewsRepository(db)

    def list_sources(self) -> list[dict]:
        return [self._source_dict(s) for s in self.repo.list_sources()]

    def create_source(self, data: dict) -> dict:
        name = str(data.get("name") or "").strip()
        kind = str(data.get("kind") or "人物").strip()
        if not name:
            raise InvalidRequestError("名称/关键词不能为空")
        if kind not in VALID_KINDS:
            raise InvalidRequestError(f"不支持的来源类型: {kind}")
        rss_url = str(data.get("rss_url") or "").strip() or None
        record = self.repo.create_source(
            name=name, kind=kind, rss_url=rss_url,
            enabled=bool(data.get("enabled", True)),
        )
        return self._source_dict(record)

    def update_source(self, source_id: int, data: dict) -> dict:
        record = self.repo.get_source(source_id)
        if record is None:
            raise NotFoundError("来源不存在")
        fields = {}
        if "name" in data:
            name = str(data["name"] or "").strip()
            if not name:
                raise InvalidRequestError("名称/关键词不能为空")
            fields["name"] = name
        if "kind" in data:
            if data["kind"] not in VALID_KINDS:
                raise InvalidRequestError(f"不支持的来源类型: {data['kind']}")
            fields["kind"] = data["kind"]
        if "rss_url" in data:
            fields["rss_url"] = str(data["rss_url"] or "").strip() or None
        if "enabled" in data:
            fields["enabled"] = bool(data["enabled"])
        if fields:
            self.repo.update_source(record, fields)
        return self._source_dict(record)

    def delete_source(self, source_id: int) -> dict:
        record = self.repo.get_source(source_id)
        if record is None:
            raise NotFoundError("来源不存在")
        self.repo.delete_source(record)
        return {"success": True, "id": source_id}

    def list_items(self, source_id=None, kind=None, limit: int = 50) -> list[dict]:
        return [self._item_dict(i) for i in self.repo.list_items(source_id, kind, limit)]

    def status(self) -> dict:
        """资讯服务可观测状态：全网搜索是否可用、已入库条数、最近抓取时间。"""
        return {
            "search_enabled": bool(serper_api_key()),
            "item_count": self.repo.count_items(),
            "last_fetched_at": self.repo.last_fetched_at(),
        }

    def refresh(self, source_id=None) -> dict:
        sources = (
            [self.repo.get_source(source_id)] if source_id is not None
            else self.repo.list_sources()
        )
        sources = [s for s in sources if s is not None and s.enabled]
        rows = []
        for source in sources:
            for item in fetch_for_source(source):
                rows.append(normalize_item(item, source.id))
            self.repo.mark_fetched(source)
        inserted = self.repo.insert_items(sort_items(unique_items(rows)))
        return {"inserted": inserted, "sources": len(sources)}

    @staticmethod
    def _source_dict(record) -> dict:
        return {field: getattr(record, field) for field in SOURCE_FIELDS}

    @staticmethod
    def _item_dict(record) -> dict:
        return {field: getattr(record, field) for field in ITEM_FIELDS}
