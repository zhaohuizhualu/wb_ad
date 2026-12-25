"""持仓用例编排。

职责：校验输入 → 调行情适配层取价 → 通过 repository 落库 → 组装响应。
不直接写 SQL，也不直接返回 Response。
"""
from concurrent.futures import ThreadPoolExecutor
import time

from app.domain.errors import InvalidRequestError, NotFoundError
from app.domain.pnl import summarize_portfolio
from app.domain.securities import detect_market, normalize_code
from app.infra import market_data
from app.repositories.portfolio import PortfolioRepository
from app.services.fx import get_exchange_rates, get_rates_updated_at

RESPONSE_FIELDS = (
    "id", "code", "name", "market", "shares", "avg_cost",
    "fee", "last_price", "last_price_date", "notes",
)


def _to_dict(position) -> dict:
    return {field: getattr(position, field) for field in RESPONSE_FIELDS}


class PortfolioService:
    def __init__(self, db):
        self.repo = PortfolioRepository(db)

    def list(self) -> list:
        return [_to_dict(position) for position in self.repo.list_all()]

    def add(self, data: dict) -> dict:
        code = normalize_code(data["code"])
        market = data.get("market") or detect_market(code)

        valid, error = market_data.validate_stock_code(code)
        if not valid:
            raise InvalidRequestError(error)

        last_price, last_price_date = market_data.fetch_last_close_price(code)
        position = self.repo.create(
            code=code,
            name=data["name"],
            market=market,
            shares=data["shares"],
            avg_cost=data.get("avg_cost"),
            fee=data.get("fee") or 0,
            last_price=last_price,
            last_price_date=last_price_date,
            notes=data.get("notes"),
        )
        return _to_dict(position)

    def update(self, item_id: int, changes: dict) -> dict:
        position = self._require(item_id)
        fields = {key: value for key, value in changes.items() if value is not None}
        if not fields:
            raise InvalidRequestError("没有要更新的字段")
        self.repo.update(position, fields)
        self.repo.commit()
        return {"success": True, "id": item_id}

    def delete(self, item_id: int) -> dict:
        position = self._require(item_id)
        self.repo.delete(position)
        self.repo.commit()
        return {"success": True, "id": item_id}

    def refresh_prices(self) -> dict:
        positions = self.repo.list_all()
        if not positions:
            return {"success": True, "updated_count": 0}
        with ThreadPoolExecutor(max_workers=6) as pool:
            quotes = list(pool.map(lambda p: market_data.fetch_last_close_price(p.code), positions))
        updated = 0
        for position, (last_price, last_price_date) in zip(positions, quotes):
            if last_price is not None:
                self.repo.set_last_price(position, last_price, last_price_date)
                updated += 1
        self.repo.commit()
        return {"success": True, "updated_count": updated}

    def summary(self) -> dict:
        rows = [_to_dict(position) for position in self.repo.list_for_summary()]
        rates = get_exchange_rates()
        summary = summarize_portfolio(rows, rates)
        summary["exchange_rates"] = {
            "USD_CNY": round(rates.get("USD", 1.0), 4),
            "HKD_CNY": round(rates.get("HKD", 1.0), 4),
            "updated_at": time.strftime(
                "%Y-%m-%d %H:%M", time.localtime(get_rates_updated_at())
            ),
        }
        return summary

    def _require(self, item_id: int):
        position = self.repo.get(item_id)
        if position is None:
            raise NotFoundError("持仓记录不存在")
        return position

    def search(self, query: str, limit: int = 5) -> list:
        query = (query or "").strip()
        if not query:
            return []
        return market_data.search_stocks(query, limit)[:limit]
