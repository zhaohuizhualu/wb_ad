/**
 * 持仓市场分布（纯函数）。
 *
 * 口径与 calcHoldingsTotals 一致：
 * - 市值 = 现价 × 持股数，缺价按 0（仍计只数）；
 * - 跨市场占比统一折人民币后再算，禁止不同币种直接相加；
 * - 盈亏仅对「现价与成本齐全」的标的计算并扣手续费，缺成本收益率为 null。
 */
import type { PortfolioItem, PortfolioSummary } from '@/lib/api'
import {
  MARKET_OPTIONS, calcMarketValue, getMarketCurrency, getMarketRate, round2,
} from './portfolio-format'

export interface MarketSlice {
  market: string
  count: number
  /** 原币持仓市值合计 */
  value: number
  /** 折合人民币市值 */
  valueCny: number
  /** 占全部持仓（折人民币）市值百分比 0-100；总市值为 0 时为 null */
  share: number | null
  /** 折人民币持仓成本（avg_cost × shares，缺失按 0） */
  costCny: number
  /** 折人民币浮动盈亏（仅现价与成本齐全的标的，已扣手续费） */
  profitCny: number
  profitRate: number | null
  currency: string
}

interface Bucket {
  count: number
  value: number
  valueCny: number
  costCny: number
  pairedMv: number
  pairedCost: number
  pairedFee: number
}

/** 按市场汇总持仓：输出顺序 A股→港股→美股，其他市场按出现顺序排末尾。 */
export function calcMarketDistribution(
  items: PortfolioItem[],
  summary: PortfolioSummary | null
): MarketSlice[] {
  const buckets = new Map<string, Bucket>()
  for (const item of items) {
    const rate = getMarketRate(item.market, summary)
    const bucket = buckets.get(item.market) || {
      count: 0, value: 0, valueCny: 0, costCny: 0, pairedMv: 0, pairedCost: 0, pairedFee: 0,
    }
    const value = calcMarketValue(item) ?? 0
    bucket.count += 1
    bucket.value += value
    bucket.valueCny += value * rate
    bucket.costCny += ((item.avg_cost ?? 0) * (item.shares ?? 0)) * rate
    if (item.last_price !== null && item.avg_cost !== null && item.shares !== null) {
      bucket.pairedMv += value * rate
      bucket.pairedCost += item.avg_cost * item.shares * rate
      bucket.pairedFee += (item.fee || 0) * rate
    }
    buckets.set(item.market, bucket)
  }

  const totalCny = Array.from(buckets.values()).reduce((s, b) => s + b.valueCny, 0)
  const ordered = [
    ...MARKET_OPTIONS.filter((m) => buckets.has(m)),
    ...Array.from(buckets.keys()).filter((m) => !MARKET_OPTIONS.includes(m)),
  ]
  return ordered.map((market) => {
    const b = buckets.get(market)!
    const profit = b.pairedMv - b.pairedCost - b.pairedFee
    const profitRate = b.pairedCost > 0 ? round2((profit / b.pairedCost) * 100) : null
    return {
      market,
      count: b.count,
      value: round2(b.value),
      valueCny: round2(b.valueCny),
      share: totalCny > 0 ? round2((b.valueCny / totalCny) * 100) : null,
      costCny: round2(b.costCny),
      profitCny: round2(profit),
      profitRate,
      currency: getMarketCurrency(market),
    }
  })
}
