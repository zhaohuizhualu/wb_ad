import { describe, expect, it } from 'vitest'
import {
  calcClosedTotals,
  calcDividendTotals,
  calcOptionSummary,
  calcStockSummary,
  groupAndSortByMarketValue,
  groupByMarket,
} from '../lib/portfolio-calc'
import type {
  ClosedOption,
  ClosedStock,
  Dividend,
  PortfolioItem,
  PortfolioSummary,
} from '../lib/api'

const summary = {
  grand_total: 500000,
  exchange_rates: { USD_CNY: 7.2, HKD_CNY: 0.9 },
} as PortfolioSummary

const stock = (over: Partial<ClosedStock> = {}) =>
  ({ market: 'A股', buy_total: 0, profit: 0, ...over } as ClosedStock)
const option = (over: Partial<ClosedOption> = {}) =>
  ({ market: '美股', margin: 0, net_premium: 0, ...over } as ClosedOption)
const dividend = (over: Partial<Dividend> = {}) =>
  ({ market: 'A股', total: 0, pay_date: null, ...over } as Dividend)

describe('groupByMarket', () => {
  it('按市场分组并保留预置的空组', () => {
    const grouped = groupByMarket(
      [{ market: 'A股' }, { market: '美股' }, { market: 'A股' }],
      ['A股', '港股', '美股']
    )
    expect(grouped['A股']).toHaveLength(2)
    expect(grouped['港股']).toEqual([])
    expect(grouped['美股']).toHaveLength(1)
  })

  it('遇到预置外的市场时自动建组', () => {
    const grouped = groupByMarket([{ market: '英股' }], ['A股'])
    expect(grouped['英股']).toHaveLength(1)
  })
})

describe('groupAndSortByMarketValue', () => {
  it('组内按人民币市值降序，跨市场汇率参与排序', () => {
    const items = [
      // 100 股 × 10 USD = 1000 USD ≈ 7200 CNY
      { market: '美股', last_price: 10, shares: 100 },
      // 100 股 × 50 CNY = 5000 CNY
      { market: 'A股', last_price: 50, shares: 100 },
    ] as PortfolioItem[]

    const grouped = groupAndSortByMarketValue(items, summary)
    // 两个市场分开排序，各自只有一个元素，不跨组比较
    expect(grouped['美股']).toHaveLength(1)
    expect(grouped['A股']).toHaveLength(1)
  })

  it('同市场内美股按折算后市值排序，而非本币市值', () => {
    const items = [
      { market: '美股', last_price: 10, shares: 10 }, // 100 USD
      { market: '美股', last_price: 5, shares: 100 }, // 500 USD → 更大
    ] as PortfolioItem[]

    const grouped = groupAndSortByMarketValue(items, summary)
    expect(grouped['美股'][0].last_price).toBe(5) // 500 USD 排在前
  })

  it('市值缺失的排在最后', () => {
    const items = [
      { market: 'A股', last_price: null, shares: 100 },
      { market: 'A股', last_price: 10, shares: 100 },
    ] as PortfolioItem[]

    const grouped = groupAndSortByMarketValue(items, summary)
    expect(grouped['A股'][0].last_price).toBe(10)
    expect(grouped['A股'][1].last_price).toBeNull()
  })

  it('负市值（做空）仍排在缺失市值之前', () => {
    // 「缺失」用 -Infinity 兜底才有意义：若退化成 0，
    // 负市值持仓会排到缺失值之后，页面顺序就变了。
    const items = [
      { market: 'A股', last_price: null, shares: 100 },
      { market: 'A股', last_price: 10, shares: -100 }, // 市值 -1000
    ] as PortfolioItem[]

    const grouped = groupAndSortByMarketValue(items, summary)
    expect(grouped['A股'][0].shares).toBe(-100) // 负市值在前
    expect(grouped['A股'][1].last_price).toBeNull() // 缺失在后
  })
})

describe('calcStockSummary', () => {
  it('成本、盈亏、收益率', () => {
    const result = calcStockSummary([
      stock({ buy_total: 1000, profit: 100 }),
      stock({ buy_total: 3000, profit: 300 }),
    ])
    expect(result.cost).toBe(4000)
    expect(result.profit).toBe(400)
    expect(result.profitRate).toBe(10)
  })

  it('成本为 0 时收益率为 null 而不是 Infinity', () => {
    const result = calcStockSummary([stock({ buy_total: 0, profit: 50 })])
    expect(result.profitRate).toBeNull()
  })

  it('空数组', () => {
    expect(calcStockSummary([])).toEqual({ cost: 0, profit: 0, profitRate: null })
  })
})

describe('calcOptionSummary', () => {
  it('保证金、净权利金、收益率', () => {
    const result = calcOptionSummary([
      option({ margin: 1000, net_premium: 50 }),
      option({ margin: 3000, net_premium: 150 }),
    ])
    expect(result.cost).toBe(4000)
    expect(result.profit).toBe(200)
    expect(result.profitRate).toBe(5)
  })

  it('保证金为 0 时收益率为 null', () => {
    expect(calcOptionSummary([option({ margin: 0, net_premium: 10 })]).profitRate).toBeNull()
  })
})

describe('calcClosedTotals', () => {
  it('跨市场先折人民币再相加', () => {
    const totals = calcClosedTotals(
      [
        stock({ market: 'A股', buy_total: 1000, profit: 100 }),
        stock({ market: '美股', buy_total: 1000, profit: 100 }), // = 7200 CNY
      ],
      [],
      summary
    )
    expect(totals.cost).toBe(8200)
    expect(totals.profit).toBe(820)
    expect(totals.profitRate).toBe(10)
  })

  it('股票与期权同时计入', () => {
    const totals = calcClosedTotals(
      [stock({ market: 'A股', buy_total: 1000, profit: 100 })],
      [option({ market: '美股', margin: 100, net_premium: 20 })], // 720 CNY / 144 CNY
      summary
    )
    expect(totals.cost).toBe(1720)
    expect(totals.profit).toBe(244)
  })

  it('全空时收益率为 null', () => {
    const totals = calcClosedTotals([], [], summary)
    expect(totals).toEqual({ cost: 0, profit: 0, profitRate: null })
  })
})

describe('calcDividendTotals', () => {
  it('全部与当年分别汇总，并折算人民币', () => {
    const result = calcDividendTotals(
      [
        dividend({ market: 'A股', total: 1000, pay_date: '2026-06-01' }),
        dividend({ market: '美股', total: 100, pay_date: '2026-03-01' }), // 720 CNY
        dividend({ market: 'A股', total: 500, pay_date: '2025-06-01' }),
      ],
      summary,
      2026
    )
    expect(result.totalCny).toBe(2220) // 1000 + 720 + 500
    expect(result.yearCny).toBe(1720) // 只算 2026
    expect(result.yield).toBeCloseTo(1720 / 500000 * 100, 5)
  })

  it('当年无股息时股息率为 null', () => {
    const result = calcDividendTotals(
      [dividend({ market: 'A股', total: 100, pay_date: '2025-01-01' })],
      summary,
      2026
    )
    expect(result.yearCny).toBe(0)
    expect(result.yield).toBeNull()
  })

  it('总市值为 0 时股息率为 null', () => {
    const result = calcDividendTotals(
      [dividend({ market: 'A股', total: 100, pay_date: '2026-01-01' })],
      { grand_total: 0, exchange_rates: { USD_CNY: 7.2, HKD_CNY: 0.9 } } as PortfolioSummary,
      2026
    )
    expect(result.yield).toBeNull()
  })

  it('pay_date 为空不影响汇总', () => {
    const result = calcDividendTotals([dividend({ market: 'A股', total: 100 })], summary, 2026)
    expect(result.totalCny).toBe(100)
    expect(result.yearCny).toBe(0)
  })
})
