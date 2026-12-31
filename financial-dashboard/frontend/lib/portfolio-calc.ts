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
  AccountProfit,
  ClosedOption,
  ClosedStock,
  Dividend,
  PortfolioItem,
  PortfolioSummary,
} from '@/lib/api'
import { MARKET_OPTIONS, calcMarketValue, getMarketCurrency, getMarketRate, round2 } from './portfolio-format'

/** 市场筛选的默认项：显示全部市场的持仓。 */
export const MARKET_FILTER_ALL = '全部'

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

/** 通用市场筛选：默认项返回全部，否则只保留对应市场（不修改入参）。 */
export function filterByMarket<T extends { market: string }>(
  items: T[],
  marketFilter: string
): T[] {
  if (!marketFilter || marketFilter === MARKET_FILTER_ALL) return [...items]
  return items.filter((item) => item.market === marketFilter)
}

/** 市场筛选：默认项返回全部，否则只保留对应市场的持仓（不修改入参）。 */
export function filterHoldingsByMarket(
  items: PortfolioItem[],
  marketFilter: string
): PortfolioItem[] {
  return filterByMarket(items, marketFilter)
}

/**
 * 市场作用域：选定具体市场时保持原币（汇率视为 1），
 * 默认「全部」时按当日汇率折合人民币。供各明细板块的筛选联动汇总共用。
 */
function marketScope<T extends { market: string }>(
  items: T[],
  summary: PortfolioSummary | null,
  marketFilter: string
) {
  const singleMarket = !marketFilter || marketFilter === MARKET_FILTER_ALL ? null : marketFilter
  const scoped = singleMarket ? items.filter((i) => i.market === singleMarket) : items
  const rateOf = (item: T) => (singleMarket ? 1 : getMarketRate(item.market, summary))
  return {
    singleMarket,
    scoped,
    rateOf,
    currency: singleMarket ? getMarketCurrency(singleMarket) : '¥',
    convertedToCny: singleMarket === null,
  }
}

/** 跨市场按「人民币金额」降序；金额缺失排最后（不修改入参）。 */
export function sortByCnyAmount<T extends { market: string }>(
  items: T[],
  summary: PortfolioSummary | null,
  amountOf: (item: T) => number | null
): T[] {
  const cny = (item: T) => {
    const amount = amountOf(item)
    return amount === null || amount === undefined ? -Infinity : amount * getMarketRate(item.market, summary)
  }
  return [...items].sort((a, b) => cny(b) - cny(a))
}

/**
 * 按市场顺序排列（默认 A股 → 港股 → 美股），组内保持原相对顺序（稳定排序），
 * 预置顺序之外的市场排在末尾。供各合并板块共用，不修改入参。
 */
export function sortByMarket<T extends { market: string }>(
  items: T[],
  marketOrder: readonly string[] = MARKET_OPTIONS
): T[] {
  const rank = (market: string) => {
    const idx = marketOrder.indexOf(market)
    return idx === -1 ? marketOrder.length : idx
  }
  return [...items].sort((a, b) => rank(a.market) - rank(b.market))
}

/** 合并后的持仓排序：跨市场按「人民币市值」降序；市值缺失排最后（不修改入参）。 */
export function sortHoldingsByCnyMarketValue(
  items: PortfolioItem[],
  summary: PortfolioSummary | null
): PortfolioItem[] {
  return [...items].sort((a, b) => {
    const mvA = (calcMarketValue(a) ?? -Infinity) * getMarketRate(a.market, summary)
    const mvB = (calcMarketValue(b) ?? -Infinity) * getMarketRate(b.market, summary)
    return mvB - mvA
  })
}

export interface HoldingsTotals {
  marketValue: number
  cost: number
  profit: number
  profitRate: number | null
  currency: string
  /** true 表示跨市场按当日汇率折算成人民币后的汇总 */
  convertedToCny: boolean
}

/**
 * 持仓板块汇总行：
 * - 选定具体市场：只汇总该市场持仓，保持该市场原货币（不换算）；
 * - 默认（全部市场）：各市场先按当日汇率折人民币再相加，统一用 ¥ 表示。
 *
 * 口径与后端 summarize_portfolio 一致：市值/成本缺失按 0；
 * 盈亏仅对「现价与成本齐全」的标的计算并扣手续费，避免缺价产生假亏损；
 * 配对成本为 0 时收益率为 null。
 */
export function calcHoldingsTotals(
  items: PortfolioItem[],
  summary: PortfolioSummary | null,
  marketFilter: string
): HoldingsTotals {
  const { singleMarket, scoped, rateOf, currency, convertedToCny } = marketScope(items, summary, marketFilter)

  let marketValue = 0
  let cost = 0
  let pairedMv = 0
  let pairedCost = 0
  let pairedFee = 0
  for (const item of scoped) {
    const rate = rateOf(item)
    marketValue += (calcMarketValue(item) ?? 0) * rate
    cost += ((item.avg_cost ?? 0) * (item.shares ?? 0)) * rate
    if (item.last_price !== null && item.avg_cost !== null && item.shares !== null) {
      pairedMv += item.last_price * item.shares * rate
      pairedCost += item.avg_cost * item.shares * rate
      pairedFee += (item.fee || 0) * rate
    }
  }
  const profit = pairedMv - pairedCost - pairedFee
  const profitRate = pairedCost > 0 ? (profit / pairedCost) * 100 : null
  return {
    marketValue: round2(marketValue),
    cost: round2(cost),
    profit: round2(profit),
    profitRate: profitRate !== null ? round2(profitRate) : null,
    currency,
    convertedToCny,
  }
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

export interface ScopedTotals {
  cost: number
  profit: number
  profitRate: number | null
  currency: string
  /** true 表示跨市场按当日汇率折算成人民币后的汇总 */
  convertedToCny: boolean
}

/** 成本/盈亏型明细板块的筛选联动汇总（清仓股票用 buy_total/profit，期权用 margin/net_premium）。 */
function calcScopedCostProfit<T extends { market: string }>(
  items: T[],
  summary: PortfolioSummary | null,
  marketFilter: string,
  costOf: (item: T) => number | null,
  profitOf: (item: T) => number | null
): ScopedTotals {
  const { scoped, rateOf, currency, convertedToCny } = marketScope(items, summary, marketFilter)
  let cost = 0
  let profit = 0
  for (const item of scoped) {
    const rate = rateOf(item)
    cost += (costOf(item) ?? 0) * rate
    profit += (profitOf(item) ?? 0) * rate
  }
  const profitRate = cost > 0 ? (profit / cost) * 100 : null
  return {
    cost: round2(cost),
    profit: round2(profit),
    profitRate: profitRate !== null ? round2(profitRate) : null,
    currency,
    convertedToCny,
  }
}

/** 已清仓股票板块汇总行：选定市场用原币，全部市场折人民币。 */
export function calcClosedStockSectionTotals(
  stocks: ClosedStock[],
  summary: PortfolioSummary | null,
  marketFilter: string
): ScopedTotals {
  return calcScopedCostProfit(stocks, summary, marketFilter, (i) => i.buy_total, (i) => i.profit)
}

/** 已清仓期权板块汇总行：选定市场用原币，全部市场折人民币。 */
export function calcClosedOptionSectionTotals(
  options: ClosedOption[],
  summary: PortfolioSummary | null,
  marketFilter: string
): ScopedTotals {
  return calcScopedCostProfit(options, summary, marketFilter, (i) => i.margin, (i) => i.net_premium)
}

export interface DividendSectionTotals {
  total: number
  count: number
  currency: string
  convertedToCny: boolean
}

/** 股息明细板块汇总行：选定市场用原币，全部市场折人民币，附记录条数。 */
export function calcDividendSectionTotals(
  dividends: Dividend[],
  summary: PortfolioSummary | null,
  marketFilter: string
): DividendSectionTotals {
  const { scoped, rateOf, currency, convertedToCny } = marketScope(dividends, summary, marketFilter)
  const total = scoped.reduce((s, d) => s + (d.total || 0) * rateOf(d), 0)
  return { total: round2(total), count: scoped.length, currency, convertedToCny }
}

/** 账户收益年度汇总点：x 轴年度、y 轴当年所有账户折人民币盈亏合计。 */
export interface YearlyProfitTotal {
  year: number
  total: number
}

/**
 * 按年度汇总账户收益（全部账户，折人民币）。
 *
 * 口径与面板合计行一致：逐条 profit_cny 求和（汇率缺失按 0 计），
 * 结果按年度升序——图表 x 轴从左到右是时间顺序。
 */
export function calcYearlyProfitTotals(items: AccountProfit[]): YearlyProfitTotal[] {
  const byYear = new Map<number, number>()
  for (const item of items) {
    byYear.set(item.year, (byYear.get(item.year) ?? 0) + (item.profit_cny ?? 0))
  }
  return Array.from(byYear.entries())
    .map(([year, total]) => ({ year, total }))
    .sort((a, b) => a.year - b.year)
}
