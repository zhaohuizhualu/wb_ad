"""宏观市场年度数据仓储。"""
from app.models.models import MacroMarketCap


class MacroRepository:
    def __init__(self, db):
        self.db = db

    def count(self) -> int:
        return self.db.query(MacroMarketCap).count()

    def list_rows(self) -> list:
        return (
            self.db.query(MacroMarketCap)
            .order_by(MacroMarketCap.market, MacroMarketCap.year)
            .all()
        )

    def replace_all(self, rows: list) -> None:
        """整体替换快照；调用方需保证 rows 非空且已通过校验。"""
        self.db.query(MacroMarketCap).delete()
        for row in rows:
            self.db.add(MacroMarketCap(
                market=row["market"],
                year=int(row["year"]),
                market_cap=float(row["market_cap"]),
                gdp=float(row["gdp"]),
            ))
        self.db.commit()
