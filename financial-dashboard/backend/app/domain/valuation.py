"""估值相关的纯计算。

集中在这里的原因：这些数直接出现在页面上，且容易被「顺手改个四舍五入」
带到错误方向。没有 I/O，可独立单测。
"""
from typing import Optional


def pct_change(current, base) -> Optional[float]:
    """(现价 / 基准 - 1) × 100。任一侧缺失或基准为 0 时返回 None。"""
    if not base or current is None:
        return None
    return (current / base - 1) * 100


def net_cash_ratio(operating_cash, net_profit) -> Optional[float]:
    """净现比 = 经营现金流净额 / 净利润。净利润为 0 或缺失时无意义。"""
    if operating_cash is None or not net_profit:
        return None
    return round(operating_cash / net_profit, 2)


def dividend_yield_pct(dividend_per_share, price) -> Optional[float]:
    """股息率(%) = 每股分红 / 股价 × 100。"""
    if not dividend_per_share or not price:
        return None
    return round(dividend_per_share / price * 100, 2)


def market_cap_in_currency(market_cap, fx_rate) -> Optional[float]:
    """市值按汇率折算到目标货币。汇率为 0/None 时返回 None（不猜）。"""
    if market_cap is None or not fx_rate:
        return None
    return round(market_cap * fx_rate, 2)


def ownership_ratio(shares, market_cap, price) -> Optional[float]:
    """持股占公司总股本的比例（0~1）：总股本由市值/股价推算。"""
    if not shares or not market_cap or not price:
        return None
    total_shares = market_cap / price
    if not total_shares:
        return None
    return shares / total_shares
