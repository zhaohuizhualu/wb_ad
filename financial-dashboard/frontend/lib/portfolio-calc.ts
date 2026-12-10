/**
 * 持仓页的派生计算（纯函数）。
 *
 * 从 app/portfolio/page.tsx 抽出，行为逐字保留（见 R7）。
 * 抽出的理由：这些函数决定「清仓总览」「股息率」「分组排序」等页面上
 * 最显眼的汇总数字，但原先埋在组件体里，既无法单测也无法复用。
 *
 * 注意所有涉及跨市场加总的地方都必须先按汇率折算成人民币——
 * 直接相加不同币种的金额是最容易犯又最难发现的错误。
 */
import type {
  ClosedOption,
  ClosedStock,
  Dividend,
  PortfolioItem,
  PortfolioSummary,
} from '@/lib/api'
import { calcMarketValue, getMarketRate, round2 } from './portfolio-format'

/** 按市场分组（保持出现顺序，不排序）。 */
export function groupByMarket<T extends { market: string }>(
  items: T[],
  seed: string[] = []
): Record<string, T[]> {
  const grouped: Record<string, T[]> = {}
  seed.forEach((m) => {
    grouped[m] = []
  })
  items.forEach((item) => {
    if (!grouped[item.market]) grouped[item.market] = []
    grouped[item.market].push(item)
  })
  return grouped
}

/** 按市场分组，组内按「人民币市值」降序；市值缺失的排在最后。 */
export function groupAndSortByMarketValue(
  items: PortfolioItem[],
  summary: PortfolioSummary | null
): Record<string, PortfolioItem[]> {
  const grouped = groupByMarket(items)
  Object.values(grouped).forEach((list) => {
    list.sort((a, b) => {
      const mvA = (calcMarketValue(a) ?? -Infinity) * getMarketRate(a.market, summary)
      const mvB = (calcMarketValue(b) ?? -Infinity) * getMarketRate(b.market, summary)
      return mvB - mvA
    })
  })
  return grouped
}

export interface ClosedSummary {
  cost: number
  profit: number
  profitRate: number | null
}

/** 已清仓股票的合计：成本、盈亏、收益率。 */
export function calcStockSummary(stocks: ClosedStock[]): ClosedSummary {
  const cost = stocks.reduce((s, i) => s + (i.buy_total || 0), 0)
  const profit = stocks.reduce((s, i) => s + (i.profit || 0), 0)
  const profitRate = cost > 0 ? (profit / cost) * 100 : null
  return {
    cost: round2(cost),
    profit: round2(profit),
    profitRate: profitRate !== null ? round2(profitRate) : null,
  }
}

/** 已清仓期权的合计：保证金、净权利金、收益率。 */
export function calcOptionSummary(options: ClosedOption[]): ClosedSummary {
  const margin = options.reduce((s, i) => s + (i.margin || 0), 0)
  const netPremium = options.reduce((s, i) => s + (i.net_premium || 0), 0)
  const profitRate = margin > 0 ? (netPremium / margin) * 100 : null
  return {
    cost: round2(margin),
    profit: round2(netPremium),
    profitRate: profitRate !== null ? round2(profitRate) : null,
  }
}

/** 清仓总览：股票 + 期权，各市场先折人民币再相加。 */
export function calcClosedTotals(
  stocks: ClosedStock[],
  options: ClosedOption[],
  summary: PortfolioSummary | null
): ClosedSummary {
  const cost =
    stocks.reduce((s, i) => s + (i.buy_total || 0) * getMarketRate(i.market, summary), 0) +
    options.reduce((s, i) => s + (i.margin || 0) * getMarketRate(i.market, summary), 0)
  const profit =
    stocks.reduce((s, i) => s + (i.profit || 0) * getMarketRate(i.market, summary), 0) +
    options.reduce((s, i) => s + (i.net_premium || 0) * getMarketRate(i.market, summary), 0)
  const profitRate = cost > 0 ? (profit / cost) * 100 : null
  return {
    cost: round2(cost),
    profit: round2(profit),
    profitRate: profitRate !== null ? round2(profitRate) : null,
  }
}

export interface DividendTotals {
  totalCny: number
  yearCny: number
  yield: number | null
}

/**
 * 股息合计：全部与当年，均按市场汇率折算人民币。
 * 股息率 = 当年股息 / 当前总市值；总市值为 0 或当年无股息时为 null。
 */
export function calcDividendTotals(
  dividends: Dividend[],
  summary: PortfolioSummary | null,
  year: number
): DividendTotals {
  const toCny = (d: Dividend) => (d.total || 0) * getMarketRate(d.market, summary)
  const totalCny = dividends.reduce((s, d) => s + toCny(d), 0)
  const yearCny = dividends
    .filter((d) => d.pay_date?.startsWith(String(year)))
    .reduce((s, d) => s + toCny(d), 0)
  const yieldPct =
    summary && summary.grand_total > 0 && yearCny > 0
      ? (yearCny / summary.grand_total) * 100
      : null
  return { totalCny, yearCny, yield: yieldPct }
}
