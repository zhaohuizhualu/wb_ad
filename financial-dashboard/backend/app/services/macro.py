"""宏观巴菲特指数用例：离线种子兜底 + 在线刷新。"""
from datetime import datetime, timezone

from app.domain.errors import InternalError
from app.domain.macro import build_response, seed_meta, seed_rows
from app.infra.worldbank import fetch_buffett_rows
from app.repositories.macro import MacroRepository


class MacroService:
    def __init__(self, db, fetcher=None):
        self.repo = MacroRepository(db)
        self.fetcher = fetcher or fetch_buffett_rows

    def series(self) -> dict:
        """读取三市场年度序列；空库时从随代码发布的快照初始化。"""
        if self.repo.count() == 0:
            self.repo.replace_all(seed_rows())
        return build_response(self._db_rows(), seed_meta())

    def refresh(self) -> dict:
        """从世界银行在线抓取并替换快照；失败抛错，不动已有数据。"""
        rows = self.fetcher()
        if not rows:
            raise InternalError("世界银行数据抓取失败: 未返回可用记录")
        self.repo.replace_all(rows)
        meta = seed_meta()
        meta["fetched_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        return build_response(self._db_rows(), meta)

    def _db_rows(self) -> list:
        return [
            {
                "market": row.market,
                "year": row.year,
                "market_cap": row.market_cap,
                "gdp": row.gdp,
            }
            for row in self.repo.list_rows()
        ]
