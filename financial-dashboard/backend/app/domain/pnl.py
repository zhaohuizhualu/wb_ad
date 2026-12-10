"""盈亏与收益计算（纯函数，无 I/O）。

这些口径直接决定页面上显示的赚亏金额：总额、盈亏、收益率、持有天数、
年化、组合市值折算。任何改动都必须先有单测覆盖，否则一次「顺手优化」
就会让用户看到错误的收益数字。

约定：入参是普通 dict（字段名与 API 响应一致），出参在原 dict 基础上
补充派生字段，不做就地修改。
"""
from datetime import datetime
from typing import Optional

MARKET_CURRENCY = {"港股": "HKD", "美股": "USD"}
DEFAULT_MARKETS = ("A股", "港股", "美股")


def safe_float(value, default=0.0) -> float:
    """None / 空串 / 非法值统一按 default 处理。"""
    if value is None:
        return default
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def days_between(start: Optional[str], end: Optional[str]) -> Optional[int]:
    if not start or not end:
        return None
    try:
        return (datetime.strptime(end[:10], "%Y-%m-%d") - datetime.strptime(start[:10], "%Y-%m-%d")).days
    except (TypeError, ValueError):
        return None


def _rounded(value):
    return round(value, 2) if value is not None else None


def _annualised(profit_rate, holding_days):
    if profit_rate is None or not holding_days or holding_days <= 0:
        return None
    return profit_rate * 365 / holding_days


def enrich_closed_stock(item: dict) -> dict:
    """已清仓股票：买入/卖出总额、盈亏、收益率、持有天数、年化。"""
    fee = safe_float(item.get("fee", 0))
    shares = safe_float(item.get("shares"))
    buy_price = item.get("buy_price")
    sell_price = item.get("sell_price")

    buy_total = buy_price * shares if buy_price is not None else None
    sell_total = sell_price * shares if sell_price is not None else None
    complete = buy_total is not None and sell_total is not None

    profit = (sell_total - buy_total - fee) if complete else None
    profit_rate = (profit / buy_total * 100) if (profit is not None and buy_total and buy_total > 0) else None
    holding_days = days_between(item.get("buy_date"), item.get("sell_date"))

    enriched = dict(item)
    enriched.update({
        "fee": fee,
        "buy_total": _rounded(buy_total),
        "sell_total": _rounded(sell_total),
        "profit": _rounded(profit),
        "profit_rate": _rounded(profit_rate),
        "holding_days": holding_days,
        "annualized": _rounded(_annualised(profit_rate, holding_days)),
    })
    return enriched


def option_net_premium(direction, open_total, close_total, fee) -> Optional[float]:
    """卖出方向净收权利金 = 开仓总额 - 平仓总额；买入方向相反。均再扣手续费。"""
    if open_total is None or close_total is None:
        return None
    d = (direction or "").lower()
    if d.startswith("sell"):
        net = open_total - close_total
    elif d.startswith("buy"):
        net = close_total - open_total
    else:
        return None
    return net - fee


def enrich_closed_option(item: dict) -> dict:
    """已清仓期权：开/平仓总额、净权利金、保证金、收益率、持有天数、年化。"""
    fee = safe_float(item.get("fee", 0))
    contracts = safe_float(item.get("contracts"))
    multiplier = safe_float(item.get("multiplier")) or 100
    open_premium = item.get("open_premium")
    close_premium = item.get("close_premium")
    strike = item.get("strike_price")

    open_total = open_premium * contracts * multiplier if open_premium is not None else None
    close_total = close_premium * contracts * multiplier if close_premium is not None else None
    net_premium = option_net_premium(item.get("direction"), open_total, close_total, fee)

    margin = strike * contracts * multiplier if (strike is not None and contracts and multiplier) else None
    profit_rate = (net_premium / margin * 100) if (net_premium is not None and margin and margin > 0) else None
    holding_days = days_between(item.get("open_date"), item.get("close_date"))

    enriched = dict(item)
    enriched.update({
        "fee": fee,
        "open_total": _rounded(open_total),
        "close_total": _rounded(close_total),
        "net_premium": _rounded(net_premium),
        "margin": _rounded(margin),
        "profit_rate": _rounded(profit_rate),
        "holding_days": holding_days,
        "annualized": _rounded(_annualised(profit_rate, holding_days)),
    })
    return enriched


def dividend_total(shares, dividend_per_share) -> Optional[float]:
    """分红总额 = 持股数 × 每股股息。缺每股股息时无意义，返回 None。"""
    if dividend_per_share is None:
        return None
    return round((shares or 0) * dividend_per_share, 2)


def summarize_portfolio(rows: list, rates: dict) -> dict:
    """按市场聚合市值/成本/盈亏，并用汇率折算成人民币口径。

    rows 需含 code/name/market/shares/avg_cost/fee/last_price/last_price_date。
    rates 为「币种 -> 兑人民币汇率」，缺失时按 1.0 处理（宁可偏保守也不报错）。
    """
    markets = {name: [] for name in DEFAULT_MARKETS}
    totals = {name: 0.0 for name in DEFAULT_MARKETS}
    cost_totals = {name: 0.0 for name in DEFAULT_MARKETS}

    for item in rows:
        market = item["market"]
        if market not in markets:
            markets[market] = []
            totals[market] = 0.0
            cost_totals[market] = 0.0
        markets[market].append(item)

        rate = rates.get(MARKET_CURRENCY[market], 1.0) if market in MARKET_CURRENCY else 1.0
        shares = item["shares"]
        if item["last_price"] is not None and shares is not None:
            totals[market] += item["last_price"] * shares * rate
        if item["avg_cost"] is not None and shares is not None:
            cost_totals[market] += item["avg_cost"] * shares * rate

    summary = {
        market: {
            "items": items,
            "total_market_value": round(totals[market], 2),
            "total_cost": round(cost_totals[market], 2),
            "total_profit": round(totals[market] - cost_totals[market], 2),
            "profit_rate": (
                round((totals[market] - cost_totals[market]) / cost_totals[market] * 100, 2)
                if cost_totals[market] > 0 else None
            ),
        }
        for market, items in markets.items()
        if items
    }

    grand_total = sum(totals.values())
    grand_cost = sum(cost_totals.values())

    return {
        "markets": summary,
        "grand_total": round(grand_total, 2),
        "grand_cost": round(grand_cost, 2),
        "grand_profit": round(grand_total - grand_cost, 2),
        "grand_profit_rate": (
            round((grand_total - grand_cost) / grand_cost * 100, 2) if grand_cost > 0 else None
        ),
    }
