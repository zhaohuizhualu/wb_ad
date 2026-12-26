import { describe, it, expect } from 'vitest'
import { calcMarketDistribution } from '../lib/portfolio-distribution'
import type { PortfolioItem, PortfolioSummary } from '../lib/api'

const summary = {
  markets: {},
  grand_total: 0,
  grand_cost: 0,
  grand_profit: 0,
  grand_profit_rate: null,
  exchange_rates: { USD_CNY: 7, HKD_CNY: 0.9, updated_at: '2026-12-26' },
} as PortfolioSummary

const item = (over: Partial<PortfolioItem> = {}) => ({
  id: 1,
  code: '600519.SH',
  name: '贵州茅台',
  market: 'A股',
  shares: 1000,
  avg_cost: 8,
  fee: 5,
  last_price: 10,
  last_price_date: '2026-12-26',
  notes: null,
  ...over,
} as PortfolioItem)

describe('calcMarketDistribution 市场分布', () => {
  it('按 A股→港股→美股 输出只数、原币市值、折人民币、占比与盈亏', () => {
    const items = [
      item({ id: 3, market: '美股', code: 'AAPL', last_price: 50, shares: 10, avg_cost: null, fee: 0 }),
      item({ id: 1, market: 'A股' }),
      item({ id: 2, market: '港股', code: '00700', last_price: 100, shares: 100, avg_cost: 80, fee: 0 }),
    ]
    const slices = calcMarketDistribution(items, summary)
    expect(slices.map((s) => s.market)).toEqual(['A股', '港股', '美股'])

    const [a, hk, us] = slices
    expect(a).toMatchObject({
      count: 1, value: 10000, valueCny: 10000, costCny: 8000,
      profitCny: 1995, currency: '¥', share: 44.44,
    })
    expect(a.profitRate).toBeCloseTo(24.94, 2)
    expect(hk).toMatchObject({
      count: 1, value: 10000, valueCny: 9000, costCny: 7200,
      profitCny: 1800, currency: 'HK$', share: 40,
    })
    expect(us).toMatchObject({
      count: 1, value: 500, valueCny: 3500, costCny: 0,
      profitCny: 0, profitRate: null, currency: '$', share: 15.56,
    })
  })

  it('无持仓返回空数组；缺价持仓市值按 0 计但仍计入只数', () => {
    expect(calcMarketDistribution([], summary)).toEqual([])
    const slices = calcMarketDistribution([item({ last_price: null })], summary)
    expect(slices).toHaveLength(1)
    expect(slices[0]).toMatchObject({ market: 'A股', count: 1, value: 0, valueCny: 0, share: null })
  })

  it('全部市值为 0 时占比为 null 而不产生 NaN', () => {
    const slices = calcMarketDistribution([item({ last_price: null })], null)
    expect(slices[0].share).toBeNull()
  })

  it('多个同市场标的合并为一条，非标准市场排在末尾', () => {
    const items = [
      item({ id: 1, market: 'A股', shares: 100, last_price: 10 }),
      item({ id: 2, market: 'A股', code: '000001.SZ', shares: 100, last_price: 20 }),
      item({ id: 3, market: '其他', shares: 1, last_price: 5 }),
    ]
    const slices = calcMarketDistribution(items, summary)
    expect(slices.map((s) => s.market)).toEqual(['A股', '其他'])
    expect(slices[0].count).toBe(2)
    expect(slices[0].value).toBe(3000)
  })
})
