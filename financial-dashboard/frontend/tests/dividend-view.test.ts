import { describe, it, expect } from 'vitest'
import {
  isDividendSupported,
  toChartData,
  hasAnyYield,
  prepareDividendChart,
  prepareDividendAmountChart,
} from '@/lib/dividend-view'

const resp = (over = {}) => ({
  code: '600519.SH',
  supported: true,
  series: [
    { year: 2022, dividend: 0, year_end_close: 1500, yield_pct: 0, total_amount: 0 },
    { year: 2023, dividend: 30.876, year_end_close: 1800, yield_pct: 1.72, total_amount: 38.79 },
    { year: 2024, dividend: 51.555, year_end_close: 1600, yield_pct: 3.22, total_amount: 64.76 },
  ],
  ...over,
})

describe('isDividendSupported', () => {
  it('A 股支持（含沪深京）', () => {
    expect(isDividendSupported('600519.SH')).toBe(true)
    expect(isDividendSupported('000001.SZ')).toBe(true)
    expect(isDividendSupported('430047.BJ')).toBe(true)
  })

  it('港美股不支持（无分红数据源）', () => {
    expect(isDividendSupported('09992.HK')).toBe(false)
    expect(isDividendSupported('AAPL.O')).toBe(false)
    expect(isDividendSupported('TSLA.O')).toBe(false)
  })

  it('大小写不敏感', () => {
    expect(isDividendSupported('600519.sh')).toBe(true)
  })

  it('必须以后缀结尾，中间出现不算（防误判）', () => {
    // 若误用 includes，"600519.SH.O" 会被当成 A 股
    expect(isDividendSupported('600519.SH.O')).toBe(false)
    expect(isDividendSupported('SH600519')).toBe(false)
  })
})

describe('toChartData', () => {
  it('保留年份顺序与股息率', () => {
    const data = toChartData(resp())
    expect(data.map((d) => d.year)).toEqual([2022, 2023, 2024])
    expect(data.map((d) => d.yield_pct)).toEqual([0, 1.72, 3.22])
  })

  it('无年末价(分母缺失)的项 yield 为 null，不画柱', () => {
    const data = toChartData(
      resp({
        series: [
          { year: 2024, dividend: 51.555, year_end_close: null, yield_pct: null, total_amount: 40 },
        ],
      })
    )
    expect(data[0].yield_pct).toBeNull()
    expect(data[0].dividend).toBe(51.555)
  })

  it('空响应返回空数组', () => {
    expect(toChartData({ code: 'x', supported: false, series: [] })).toEqual([])
  })

  it('有分红但无价格的项不显示为 0', () => {
    const data = toChartData(
      resp({
        series: [
          { year: 2023, dividend: 30.88, year_end_close: null, yield_pct: null, total_amount: 40 },
          { year: 2024, dividend: 0, year_end_close: 1600, yield_pct: 0, total_amount: 0 },
        ],
      })
    )
    // null 与 0 必须区分：前者是算不出，后者是没分红
    expect(data[0].yield_pct).toBeNull()
    expect(data[1].yield_pct).toBe(0)
  })
})

describe('hasAnyYield', () => {
  it('全为 0 时返回 false（没分红，不值得画图）', () => {
    expect(hasAnyYield([{ year: 2022, dividend: 0, year_end_close: 1500, yield_pct: 0, total_amount: 0 }])).toBe(false)
  })

  it('有非零股息率返回 true', () => {
    expect(hasAnyYield(resp().series)).toBe(true)
  })

  it('有可算的分红但股息率为 null 时返回 true（值得提示数据缺失）', () => {
    expect(hasAnyYield([{ year: 2024, dividend: 50, year_end_close: null, yield_pct: null, total_amount: 40 }])).toBe(true)
  })

  it('空序列返回 false', () => {
    expect(hasAnyYield([])).toBe(false)
  })
})

describe('prepareDividendChart', () => {
  it('有非零股息率时返回图表数据', () => {
    expect(prepareDividendChart(resp())).toHaveLength(3)
  })

  it('未加载/不支持时返回 null（页面据此不渲染）', () => {
    expect(prepareDividendChart(null)).toBeNull()
    expect(prepareDividendChart(resp({ supported: false }))).toBeNull()
  })

  it('全 0（从未分红）时返回 null', () => {
    const allZero = resp({
      series: [{ year: 2022, dividend: 0, year_end_close: 1500, yield_pct: 0, total_amount: 0 }],
    })
    expect(prepareDividendChart(allZero)).toBeNull()
  })
})


describe('prepareDividendAmountChart', () => {
  it('返回年份与分红总额序列（亿元）', () => {
    const data = prepareDividendAmountChart(resp())
    expect(data).not.toBeNull()
    expect(data!.map((d) => d.year)).toEqual([2022, 2023, 2024])
    expect(data!.map((d) => d.total_amount)).toEqual([0, 38.79, 64.76])
  })

  it('未加载/不支持时返回 null（页面据此不渲染）', () => {
    expect(prepareDividendAmountChart(null)).toBeNull()
    expect(prepareDividendAmountChart(resp({ supported: false }))).toBeNull()
  })

  it('全 0（从未分红）时返回 null', () => {
    const allZero = resp({
      series: [{ year: 2022, dividend: 0, year_end_close: 1500, yield_pct: 0, total_amount: 0 }],
    })
    expect(prepareDividendAmountChart(allZero)).toBeNull()
  })

  it('股息率为 null 但有分红总额的年份仍显示（两口径独立）', () => {
    const data = prepareDividendAmountChart(
      resp({
        series: [
          { year: 2024, dividend: 51.55, year_end_close: null, yield_pct: null, total_amount: 64.76 },
        ],
      })
    )
    expect(data).toHaveLength(1)
    expect(data![0].total_amount).toBe(64.76)
  })
})
