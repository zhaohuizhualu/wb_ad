"""历年股息率的纯计算口径（无 I/O）。

口径见 ADR 0009。这里只做两件事：
1. 把东财分红原始记录按「报告年度」聚合成每股派息；
2. 结合每年年末收盘价，生成给定年份序列的股息率。

之所以是纯函数：口径错了不会报错，只会显示错的数字，必须能独立单测。
"""
from typing import Optional


def _num(value) -> Optional[float]:
    """把接口返回的数值（可能是字符串/None）转成 float，失败返回 None。"""
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def aggregate_dividend_by_year(rows) -> dict:
    """按报告年度聚合每股派息（元）。

    - 用 REPORT_DATE 的年份归属，不用 EX_DIVIDEND_DATE：年报常在次年除息，
      按除息年会把 2023 年度分红算到 2024，与公司财报年份对不上。
    - PRETAX_BONUS_RMB 是「每 10 股税前派息」，需除以 10 才是每股。
    - 同一年多次分红（中期 + 年报）相加。
    """
    by_year = {}
    for row in rows or []:
        report_date = str(row.get("REPORT_DATE") or "")
        year_text = report_date[:4]
        if not year_text.isdigit():
            continue
        bonus_per_10 = _num(row.get("PRETAX_BONUS_RMB"))
        if not bonus_per_10:
            continue
        year = int(year_text)
        by_year[year] = by_year.get(year, 0.0) + bonus_per_10 / 10.0
    return by_year


def build_yield_series(
    years,
    dividend_by_year: dict,
    year_end_prices: dict,
) -> list:
    """生成股息率序列。

    years                —— 年份列表（前端年度财务年份），保持传入顺序。
    dividend_by_year     —— {year: 每股派息}，缺年份视为 0（当年没分红）。
    year_end_prices      —— {year: 年末收盘价}，缺年份/为 0 时无法算股息率。

    返回项：{year, dividend, year_end_close, yield_pct}
    - 没分红：dividend=0 且 yield_pct=0（0 是「没分红」的明确信号）。
    - 有分红但没年末价：yield_pct=None（算不出，不能当 0 误报成没分红）。
    """
    series = []
    for year in years:
        dividend = float(dividend_by_year.get(year) or 0.0)
        price = _num(year_end_prices.get(year))
        if dividend <= 0:
            yield_pct = 0.0
        elif price:
            yield_pct = round(dividend / price * 100, 2)
        else:
            yield_pct = None
        series.append(
            {
                "year": year,
                "dividend": round(dividend, 4),
                "year_end_close": price,
                "yield_pct": yield_pct,
            }
        )
    return series
