#!/usr/bin/env python3
"""量化 ADR 0004 缺陷 1（YTD 汇率键错配）的历史数值影响。

历史缺陷（R4 已修复）
---------------------
`_compute_ytd` 曾写：

    rates = get_exchange_rates()            # 键是币种 {'USD': 7.2, 'HKD': 0.92, 'CNY': 1.0}
    rate  = rates.get(position.market, 1.0) # 却拿市场名 '美股' / '港股' 去取

市场名不是币种键，`rate` 恒为 1.0，港美股市值从未折算成人民币。
现已改为 `rates.get(market_to_currency(position.market), 1.0)`。

本脚本保留作「修复前 vs 修复后」的对照工具与历史档案：
- 合成情景里的「当前口径」指的是**缺陷行为**，用于解释当时的偏差
- 真实持仓模式展示的权重对比，提醒线上数据已按正确口径重算

用法
----
    python3 scripts/quantify_ytd_currency.py            # 读 data/db.sqlite3 的真实持仓
    python3 scripts/quantify_ytd_currency.py --demo     # 用合成情景演示（含 YTD 偏差）

只读数据库，不写入任何内容。脚本不修正缺陷，只负责把代价摊开。
"""

import argparse
import sqlite3
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "data" / "db.sqlite3"

MARKET_CURRENCY = {"A股": "CNY", "港股": "HKD", "美股": "USD"}

# 代码里 get_exchange_rates() 抛异常时的 fallback 值，作为兜底参考汇率
FALLBACK_RATES = {"CNY": 1.0, "HKD": 0.92, "USD": 7.2}


def load_rates():
    """优先取线上汇率，失败回落到内置参考值。"""
    try:
        # 静音 loguru：汇率降级时会打 WARNING，会污染下面的报表输出
        try:
            from loguru import logger

            logger.remove()
        except Exception:
            pass
        sys.path.insert(0, str(BASE_DIR))
        from app.services.fx import get_exchange_rates

        rates = get_exchange_rates()
        if rates and rates.get("USD"):
            return rates, "线上实时汇率"
    except Exception as exc:  # 网络不可用时不该让量化跑不起来
        return FALLBACK_RATES, "内置参考汇率（取线上失败：%s）" % type(exc).__name__
    return FALLBACK_RATES, "内置参考汇率"


def read_positions():
    """从生产库读持仓。缺库或空表时返回空列表。"""
    if not DB_PATH.exists():
        return []
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    try:
        rows = con.execute(
            "SELECT code, name, market, shares, last_price FROM portfolio"
        ).fetchall()
    finally:
        con.close()
    return [dict(r) for r in rows]


def weight_blend(items, rate_of):
    """按 (市值 × 汇率) 加权求平均收益率；items 为 (ytd, value_local, market)。"""
    numerator = denominator = 0.0
    for ytd, value, market in items:
        weighted = value * rate_of(market)
        numerator += ytd * weighted
        denominator += weighted
    return (numerator / denominator) if denominator else None


def broken_rate(_market):
    """复刻当前实现：市场名当币种键取不到，恒 1.0。"""
    return 1.0


def fixed_rate(market):
    return RATES.get(MARKET_CURRENCY.get(market, "CNY"), 1.0)


def report_synthetic():
    """合成情景：完整展示 YTD 与权重偏差。"""
    scenarios = [
        ("只持 A 股", [("A股", 1_000_000, 12.0)]),
        ("只持美股", [("美股", 50_000, 35.0)]),
        ("A 股为主 + 少量美股", [("A股", 1_000_000, 12.0), ("美股", 50_000, 35.0)]),
        ("A 股 + 港股", [("A股", 1_000_000, 12.0), ("港股", 500_000, -8.0)]),
        (
            "三市场均衡",
            [("A股", 600_000, 12.0), ("港股", 400_000, 5.0), ("美股", 30_000, 40.0)],
        ),
        (
            "港美股为主",
            [("A股", 100_000, 12.0), ("港股", 1_000_000, 5.0), ("美股", 50_000, 40.0)],
        ),
    ]

    print()
    print("=" * 78)
    print("  合成情景：portfolio_ytd 在两种口径下的差异")
    print("=" * 78)
    print("  当前口径 = 按本币市值加权（缺陷行为）")
    print("  正确口径 = 按人民币市值加权")
    print()
    header = "  %-22s %12s %12s %10s" % ("情景", "当前", "正确", "差值")
    print(header)
    print("  " + "-" * 74)

    max_gap = 0.0
    for label, positions in scenarios:
        items = [(ytd, value, market) for market, value, ytd in positions]
        broken = weight_blend(items, broken_rate)
        fixed = weight_blend(items, fixed_rate)
        gap = fixed - broken
        max_gap = max(max_gap, abs(gap))
        flag = "  ← 无影响" if abs(gap) < 0.005 else ""
        print("  %-22s %11.2f%% %11.2f%% %+9.2fpp%s" % (label, broken, fixed, gap, flag))

    print()
    print("  结论：单市场持仓（无论 A 股还是美股）完全不受影响——")
    print("  只有一种币种时汇率是公因子，会在加权平均里被约掉。")
    print("  跨市场持仓才失真，最大偏差 %.2f 个百分点。" % max_gap)
    print()

    # 明细市值偏差：这是用户真正看到的
    print("=" * 78)
    print("  明细表「市值（人民币）」列：实际显示值 vs 应有值")
    print("=" * 78)
    print()
    print("  %-10s %14s %8s %14s %8s" % ("市场", "本币市值", "汇率", "折人民币", "倍数"))
    print("  " + "-" * 70)
    for market, currency in (("A股", "CNY"), ("港股", "HKD"), ("美股", "USD")):
        rate = fixed_rate(market)
        local = 100_000.0
        print(
            "  %-10s %12.0f %8.2f %14.0f %7.1fx"
            % (market + "(" + currency + ")", local, rate, local * rate, rate)
        )
    print()
    print("  表头写的是「人民币」，存的却是本币金额：美股持仓会以美元数字")
    print("  冒充人民币，误差正好等于汇率倍数。这不是权重失真，是直接显示错。")
    print()


def report_real():
    """真实持仓：数据库里没有年初价，只能量化市值列与权重。"""
    positions = read_positions()
    if not positions:
        print()
        print("  data/db.sqlite3 中 portfolio 表为空（本地为测试库）。")
        print("  在服务器上运行可读取真实持仓：")
        print("      cd /opt/wb_ad && ./venv/bin/python \\")
        print("          financial-dashboard/backend/scripts/quantify_ytd_currency.py")
        print()
        print("  下面改用合成情景演示。")
        report_synthetic()
        return

    print()
    print("=" * 78)
    print("  真实持仓：市值列偏差与权重偏差（汇率来源：%s）" % RATES_SOURCE)
    print("=" * 78)
    print()
    print(
        "  %-14s %-6s %10s %12s %12s %10s %10s"
        % ("标的", "市场", "汇率", "本币市值", "人民币市值", "现有权重", "应有权重")
    )
    print("  " + "-" * 82)

    total_local = total_fixed = 0.0
    rows = []
    for p in positions:
        price = p.get("last_price")
        shares = p.get("shares") or 0
        if not price or not shares:
            continue
        market = p.get("market") or "A股"
        local_value = float(price) * float(shares)
        rate = fixed_rate(market)
        rows.append((p, market, rate, local_value, local_value * rate))
        total_local += local_value
        total_fixed += local_value * rate

    if not rows:
        print("  没有可计算的持仓（last_price 或 shares 为空）。")
        return

    for p, market, rate, local_value, fixed_value in rows:
        print(
            "  %-14s %-6s %9.2f %12.0f %12.0f %9.1f%% %9.1f%%"
            % (
                (p.get("name") or p["code"])[:12],
                market,
                rate,
                local_value,
                fixed_value,
                local_value / total_local * 100 if total_local else 0,
                fixed_value / total_fixed * 100 if total_fixed else 0,
            )
        )

    print("  " + "-" * 82)
    print(
        "  %-14s %-6s %9s %12.0f %12.0f %9s %9s"
        % ("合计", "", "", total_local, total_fixed, "100%", "100%")
    )
    print()
    markets = {m for _, m, _, _, _ in rows}
    if len(markets) == 1:
        print("  当前持仓只涉及一个市场（%s），缺陷对 YTD 与权重均无影响。" % markets.pop())
    else:
        print("  涉及 %d 个市场，权重已发生偏移，YTD 加权结果会偏离正确值。" % len(markets))
    print("  修正后总市值会从 %.0f 变为 %.0f（本币混算 → 人民币口径）。"
          % (total_local, total_fixed))
    print()


def main():
    parser = argparse.ArgumentParser(description="量化 YTD 汇率键错配的影响")
    parser.add_argument("--demo", action="store_true", help="只跑合成情景")
    args = parser.parse_args()

    if args.demo:
        report_synthetic()
    else:
        report_real()


RATES, RATES_SOURCE = load_rates()

if __name__ == "__main__":
    main()
