import { describe, expect, it } from 'vitest'
import {
  MARKET_FILTER_ALL,
  calcClosedOptionSectionTotals,
  calcClosedStockSectionTotals,
  calcClosedTotals,
  calcDividendSectionTotals,
  calcDividendTotals,
  calcHoldingsTotals,
  calcOptionSummary,
  calcStockSummary,
  calcYearlyProfitTotals,
  filterByMarket,
  filterHoldingsByMarket,
  groupAndSortByMarketValue,
  groupByMarket,
  sortByCnyAmount,
  sortByMarket,
  sortHoldingsByCnyMarketValue,
} from '../lib/portfolio-calc'
import type {
  AccountProfit,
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
const holding = (over: Partial<PortfolioItem> = {}) =>
  ({ last_price: null, shares: null, avg_cost: null, ...over } as PortfolioItem)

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

describe('持仓合并板块：筛选 / 排序 / 汇总', () => {
  const holdings = [
    holding({ id: 1, market: 'A股', last_price: 10, shares: 100, avg_cost: 8 }), // 市值 1000 CNY，成本 800
    holding({ id: 2, market: '港股', last_price: 10, shares: 100, avg_cost: 8 }), // 市值 1000 HKD，成本 800 HKD
    holding({ id: 3, market: '美股', last_price: 10, shares: 10, avg_cost: 8 }), // 市值 100 USD，成本 80 USD
  ]

  it('默认筛选返回全部持仓，指定市场只返回该市场', () => {
    expect(MARKET_FILTER_ALL).toBe('全部')
    expect(filterHoldingsByMarket(holdings, MARKET_FILTER_ALL)).toHaveLength(3)
    expect(filterHoldingsByMarket(holdings, '港股').map((i) => i.id)).toEqual([2])
    expect(filterHoldingsByMarket(holdings, '未知市场')).toEqual([])
    // 不修改原数组
    expect(holdings.map((i) => i.id)).toEqual([1, 2, 3])
  })

  it('跨市场按人民币市值降序，汇率参与排序，缺失市值排最后', () => {
    const mixed = [
      holding({ id: 1, market: 'A股', last_price: 500, shares: 1 }), // 500 CNY
      holding({ id: 2, market: '美股', last_price: 100, shares: 1 }), // 100 USD = 720 CNY
      holding({ id: 3, market: '港股', last_price: 1000, shares: 1 }), // 1000 HKD = 900 CNY
      holding({ id: 4, market: 'A股', last_price: null, shares: 1 }), // 缺失
    ]
    expect(sortHoldingsByCnyMarketValue(mixed, summary).map((i) => i.id)).toEqual([3, 2, 1, 4])
    // 不修改原数组
    expect(mixed[0].id).toBe(1)
  })

  it('筛选特定市场时只汇总该市场且保持原币，不折算', () => {
    const result = calcHoldingsTotals(holdings, summary, '港股')
    expect(result.marketValue).toBe(1000) // 1000 HKD，不是 900 CNY
    expect(result.cost).toBe(800)
    expect(result.profit).toBe(200)
    expect(result.profitRate).toBe(25)
    expect(result.currency).toBe('HK$')
    expect(result.convertedToCny).toBe(false)
  })

  it('默认汇总全部市场并按当日汇率折算人民币', () => {
    const result = calcHoldingsTotals(holdings, summary, MARKET_FILTER_ALL)
    // 1000 CNY + 1000 HKD*0.9 + 100 USD*7.2 = 1000 + 900 + 720 = 2620
    expect(result.marketValue).toBe(2620)
    // 800 + 720 + 576 = 2096
    expect(result.cost).toBe(2096)
    expect(result.profit).toBe(524)
    expect(result.profitRate).toBeCloseTo(524 / 2096 * 100, 2)
    expect(result.currency).toBe('¥')
    expect(result.convertedToCny).toBe(true)
  })

  it('缺失市值按 0 计入；无成本时收益率为 null', () => {
    const result = calcHoldingsTotals(
      [holding({ market: 'A股', last_price: null, shares: 10, avg_cost: null })],
      summary,
      MARKET_FILTER_ALL
    )
    expect(result.marketValue).toBe(0)
    expect(result.cost).toBe(0)
    expect(result.profit).toBe(0)
    expect(result.profitRate).toBeNull()
  })

  it('与后端 pnl.py 一致：盈亏只计现价与成本齐全的标的并扣手续费，缺价不产生假亏损', () => {
    const result = calcHoldingsTotals(
      [
        holding({ market: 'A股', last_price: 10, shares: 100, avg_cost: 8, fee: 50 }), // 盈亏 1000-800-50=150
        holding({ market: 'A股', last_price: null, shares: 100, avg_cost: 8 }), // 缺价，成本 800 计入总成本但不计盈亏
      ],
      summary,
      MARKET_FILTER_ALL
    )
    expect(result.marketValue).toBe(1000)
    expect(result.cost).toBe(1600)
    expect(result.profit).toBe(150)
    expect(result.profitRate).toBeCloseTo(150 / 800 * 100, 2)
  })
})

describe('清仓 / 期权 / 股息合并板块：筛选 / 排序 / 汇总', () => {
  const closedStocks = [
    stock({ id: 1, market: 'A股', buy_total: 1000, profit: 100, sell_total: 1100 }),
    stock({ id: 2, market: '港股', buy_total: 1000, profit: 200, sell_total: 1200 }),
    stock({ id: 3, market: '美股', buy_total: 100, profit: 20, sell_total: 120 }),
  ]
  const closedOptions = [
    option({ id: 1, market: '港股', margin: 1000, net_premium: 100, close_total: 1100 }),
    option({ id: 2, market: '美股', margin: 100, net_premium: 20, close_total: 120 }),
  ]
  const dividendRows = [
    dividend({ id: 1, market: 'A股', total: 1000, pay_date: '2026-06-01' }),
    dividend({ id: 2, market: '港股', total: 100, pay_date: '2026-06-01' }),
    dividend({ id: 3, market: '美股', total: 10, pay_date: '2026-03-01' }),
  ]

  it('通用市场筛选：默认全部，指定市场只留该市场且不改入参', () => {
    expect(filterByMarket(closedStocks, MARKET_FILTER_ALL)).toHaveLength(3)
    expect(filterByMarket(closedStocks, '港股').map((i) => i.id)).toEqual([2])
    expect(filterByMarket(closedStocks, '未知市场')).toEqual([])
    expect(closedStocks.map((i) => i.id)).toEqual([1, 2, 3])
  })

  it('按市场顺序排列（A股→港股→美股），与金额大小无关，组内稳定且不改入参', () => {
    const mixed = [
      stock({ id: 1, market: '美股', sell_total: 9999 }), // 金额最大，仍排最后
      stock({ id: 2, market: '港股', sell_total: 100 }),
      stock({ id: 3, market: 'A股', sell_total: 1 }), // 金额最小，仍排最前
      stock({ id: 4, market: 'A股', sell_total: 500 }), // 同市场内保持原相对顺序
      stock({ id: 5, market: '未知市场', sell_total: 8888 }),
    ]
    expect(sortByMarket(mixed).map((i) => i.id)).toEqual([3, 4, 2, 1, 5])
    expect(mixed.map((i) => i.id)).toEqual([1, 2, 3, 4, 5])
  })

  it('已清仓股票：选定市场保持原币，默认全部折人民币', () => {
    const hk = calcClosedStockSectionTotals(closedStocks, summary, '港股')
    expect(hk.cost).toBe(1000) // 1000 HKD，不是 900 CNY
    expect(hk.profit).toBe(200)
    expect(hk.profitRate).toBe(20)
    expect(hk.currency).toBe('HK$')
    expect(hk.convertedToCny).toBe(false)

    const all = calcClosedStockSectionTotals(closedStocks, summary, MARKET_FILTER_ALL)
    // 1000 + 1000*0.9 + 100*7.2 = 2620
    expect(all.cost).toBe(2620)
    // 100 + 200*0.9 + 20*7.2 = 424
    expect(all.profit).toBe(424)
    expect(all.profitRate).toBeCloseTo(424 / 2620 * 100, 2)
    expect(all.currency).toBe('¥')
    expect(all.convertedToCny).toBe(true)
  })

  it('已清仓期权：选定市场用原币保证金/净权利金，默认全部折人民币', () => {
    const us = calcClosedOptionSectionTotals(closedOptions, summary, '美股')
    expect(us.cost).toBe(100)
    expect(us.profit).toBe(20)
    expect(us.profitRate).toBe(20)
    expect(us.currency).toBe('$')
    expect(us.convertedToCny).toBe(false)

    const all = calcClosedOptionSectionTotals(closedOptions, summary, MARKET_FILTER_ALL)
    expect(all.cost).toBe(1620) // 1000*0.9 + 100*7.2
    expect(all.profit).toBe(234) // 100*0.9 + 20*7.2
    expect(all.currency).toBe('¥')
    expect(all.convertedToCny).toBe(true)
  })

  it('股息明细：选定市场原币合计，默认全部折人民币，均返回条数', () => {
    const hk = calcDividendSectionTotals(dividendRows, summary, '港股')
    expect(hk).toEqual({ total: 100, count: 1, currency: 'HK$', convertedToCny: false })

    const all = calcDividendSectionTotals(dividendRows, summary, MARKET_FILTER_ALL)
    expect(all).toEqual({ total: 1162, count: 3, currency: '¥', convertedToCny: true }) // 1000 + 90 + 72
  })

  it('成本 / 保证金为 0 时收益率为 null，空汇总不产生 Infinity', () => {
    expect(calcClosedStockSectionTotals([], summary, MARKET_FILTER_ALL).profitRate).toBeNull()
    expect(calcClosedOptionSectionTotals([option({ margin: 0, net_premium: 10 })], summary, '美股').profitRate).toBeNull()
  })
})

describe('calcYearlyProfitTotals', () => {
  it('按年度升序汇总全部账户的折人民币盈亏', () => {
    const totals = calcYearlyProfitTotals([
      { id: 1, year: 2026, account: 'A股账户', profit: 10000, currency: 'CNY', notes: null, profit_cny: 10000 },
      { id: 2, year: 2026, account: '美股账户', profit: 500, currency: 'USD', notes: null, profit_cny: 3600 },
      { id: 3, year: 2025, account: '港股账户', profit: -200, currency: 'HKD', notes: null, profit_cny: -180 },
    ])
    expect(totals).toEqual([
      { year: 2025, total: -180 },
      { year: 2026, total: 13600 },
    ])
  })

  it('汇率缺失（profit_cny 为 null）按 0 计，不产生 NaN', () => {
    const totals = calcYearlyProfitTotals([
      { id: 4, year: 2024, account: '美股账户', profit: 500, currency: 'USD', notes: null, profit_cny: null },
    ])
    expect(totals).toEqual([{ year: 2024, total: 0 }])
  })
})
