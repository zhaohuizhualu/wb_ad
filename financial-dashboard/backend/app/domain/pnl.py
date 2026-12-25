"""盈亏与收益计算（纯函数，无 I/O）。

这些口径直接决定页面上显示的赚亏金额：总额、盈亏、收益率、持有天数、
年化、组合市值折算。任何改动都必须先有单测覆盖，否则一次「顺手优化」
就会让用户看到错误的收益数字。

约定：入参是普通 dict（字段名与 API 响应一致），出参在原 dict 基础上
补充派生字段，不做就地修改。
"""
from datetime import datetime
from typing import Optional

from app.domain.securities import market_to_currency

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
    paired_mv = {name: 0.0 for name in DEFAULT_MARKETS}
    paired_cost = {name: 0.0 for name in DEFAULT_MARKETS}
    paired_fee = {name: 0.0 for name in DEFAULT_MARKETS}

    for item in rows:
        market = item["market"]
        if market not in markets:
            markets[market] = []
            totals[market] = cost_totals[market] = 0.0
            paired_mv[market] = paired_cost[market] = paired_fee[market] = 0.0
        markets[market].append(item)

        rate = rates.get(market_to_currency(market), 1.0)
        shares = item["shares"]
        if shares is None:
            continue
        last_price = item["last_price"]
        avg_cost = item["avg_cost"]
        if last_price is not None:
            totals[market] += last_price * shares * rate
        if avg_cost is not None:
            cost_totals[market] += avg_cost * shares * rate
        # 仅对「现价与成本同时齐全」的持仓算盈亏并扣手续费，
        # 避免缺价产生 -100% 假亏损或与明细行口径不一致。
        if last_price is not None and avg_cost is not None:
            paired_mv[market] += last_price * shares * rate
            paired_cost[market] += avg_cost * shares * rate
            paired_fee[market] += safe_float(item.get("fee", 0)) * rate

    summary = {}
    for market, items in markets.items():
        if not items:
            continue
        profit = paired_mv[market] - paired_cost[market] - paired_fee[market]
        summary[market] = {
            "items": items,
            "total_market_value": round(totals[market], 2),
            "total_cost": round(cost_totals[market], 2),
            "total_profit": round(profit, 2),
            "profit_rate": (
                round(profit / paired_cost[market] * 100, 2)
                if paired_cost[market] > 0 else None
            ),
        }

    grand_total = sum(totals.values())
    grand_cost = sum(cost_totals.values())
    grand_paired_cost = sum(paired_cost.values())
    grand_profit = sum(paired_mv.values()) - grand_paired_cost - sum(paired_fee.values())

    return {
        "markets": summary,
        "grand_total": round(grand_total, 2),
        "grand_cost": round(grand_cost, 2),
        "grand_profit": round(grand_profit, 2),
        "grand_profit_rate": (
            round(grand_profit / grand_paired_cost * 100, 2) if grand_paired_cost > 0 else None
        ),
    }
