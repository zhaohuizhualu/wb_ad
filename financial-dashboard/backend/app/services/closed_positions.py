"""已清仓股票 / 期权用例编排。"""
from app.domain.errors import InvalidRequestError, NotFoundError
from app.domain.pnl import enrich_closed_option, enrich_closed_stock
from app.repositories.closed_position import ClosedOptionRepository, ClosedStockRepository

STOCK_FIELDS = (
    "id", "code", "name", "market", "buy_date", "sell_date",
    "shares", "buy_price", "sell_price", "fee", "notes",
)
OPTION_FIELDS = (
    "id", "underlying_code", "contract_code", "market", "option_type", "direction",
    "strike_price", "open_date", "close_date", "contracts", "multiplier",
    "open_premium", "close_premium", "fee", "notes",
)


def _to_dict(record, fields) -> dict:
    return {field: getattr(record, field) for field in fields}


def _changes(data: dict) -> dict:
    """只保留显式传入且非 None 的字段（None 表示「本次不改」，不是「置空」）。"""
    return {key: value for key, value in data.items() if value is not None}


class ClosedPositionService:
    def __init__(self, db):
        self.stocks = ClosedStockRepository(db)
        self.options = ClosedOptionRepository(db)

    # ---- 已清仓股票 ----

    def list_stocks(self, market=None) -> list:
        return [
            enrich_closed_stock(_to_dict(record, STOCK_FIELDS))
            for record in self.stocks.list(market)
        ]

    def add_stock(self, data: dict) -> dict:
        # 历史行为：手续费缺省按 0 落库（列可空，但空值语义应与旧实现一致）
        record = self.stocks.create(**{**data, "fee": data.get("fee") or 0})
        return {"success": True, "id": record.id}

    def update_stock(self, item_id: int, data: dict) -> dict:
        record = self.stocks.get(item_id)
        if record is None:
            raise NotFoundError("记录不存在")
        fields = _changes(data)
        if not fields:
            raise InvalidRequestError("没有要更新的字段")
        self.stocks.update(record, fields)
        return {"success": True, "id": item_id}

    def delete_stock(self, item_id: int) -> dict:
        record = self.stocks.get(item_id)
        if record is None:
            raise NotFoundError("记录不存在")
        self.stocks.delete(record)
        return {"success": True, "id": item_id}

    # ---- 已清仓期权 ----

    def list_options(self, market=None) -> list:
        return [
            enrich_closed_option(_to_dict(record, OPTION_FIELDS))
            for record in self.options.list(market)
        ]

    def add_option(self, data: dict) -> dict:
        record = self.options.create(**{**data, "fee": data.get("fee") or 0})
        return {"success": True, "id": record.id}

    def update_option(self, item_id: int, data: dict) -> dict:
        record = self.options.get(item_id)
        if record is None:
            raise NotFoundError("记录不存在")
        fields = _changes(data)
        if not fields:
            raise InvalidRequestError("没有要更新的字段")
        self.options.update(record, fields)
        return {"success": True, "id": item_id}

    def delete_option(self, item_id: int) -> dict:
        record = self.options.get(item_id)
        if record is None:
            raise NotFoundError("记录不存在")
        self.options.delete(record)
        return {"success": True, "id": item_id}
