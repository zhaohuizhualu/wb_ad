"""金融资讯来源与条目持久化。"""
from datetime import datetime

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.models import NewsItem, NewsSource


class NewsRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_sources(self) -> list[NewsSource]:
        return self.db.query(NewsSource).order_by(NewsSource.id.desc()).all()

    def get_source(self, source_id: int):
        return self.db.query(NewsSource).filter(NewsSource.id == source_id).first()

    def create_source(self, **fields) -> NewsSource:
        record = NewsSource(**fields)
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def update_source(self, record: NewsSource, fields: dict) -> None:
        for key, value in fields.items():
            setattr(record, key, value)
        self.db.commit()

    def delete_source(self, record: NewsSource) -> None:
        self.db.query(NewsItem).filter(NewsItem.source_id == record.id).delete()
        self.db.delete(record)
        self.db.commit()

    def insert_items(self, rows: list[dict]) -> int:
        """按 dedupe_key 去重插入；返回实际新增条数。"""
        existing = {
            r[0] for r in self.db.query(NewsItem.dedupe_key).all()
        }
        added = 0
        for row in rows:
            if row["dedupe_key"] in existing:
                continue
            self.db.add(NewsItem(**row))
            existing.add(row["dedupe_key"])
            added += 1
        if added:
            self.db.commit()
        return added

    def list_items(self, source_id=None, kind=None, limit: int = 50) -> list[NewsItem]:
        query = self.db.query(NewsItem)
        if source_id is not None:
            query = query.filter(NewsItem.source_id == source_id)
        if kind:
            query = query.join(NewsSource, NewsItem.source_id == NewsSource.id)
            query = query.filter(NewsSource.kind == kind)
        return query.order_by(NewsItem.published_at.desc(), NewsItem.id.desc()).limit(limit).all()

    def mark_fetched(self, record: NewsSource) -> None:
        record.last_fetched_at = datetime.utcnow()
        self.db.commit()

    def count_items(self) -> int:
        return self.db.query(NewsItem).count()

    def last_fetched_at(self):
        return self.db.query(func.max(NewsSource.last_fetched_at)).scalar()
