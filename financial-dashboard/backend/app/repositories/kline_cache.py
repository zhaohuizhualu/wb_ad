"""K 线基准值缓存持久化。

这是缓存表，不是业务事实来源：读不到、写失败都不应影响主流程。
"""
from sqlalchemy.orm import Session

from app.models.models import KlineCache


class KlineCacheRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self, key: str):
        record = self.db.query(KlineCache).filter(KlineCache.key == key).first()
        return record.value if record else None

    def set(self, key: str, value: float) -> None:
        record = self.db.query(KlineCache).filter(KlineCache.key == key).first()
        if record is None:
            self.db.add(KlineCache(key=key, value=value))
        else:
            record.value = value
        self.db.commit()
