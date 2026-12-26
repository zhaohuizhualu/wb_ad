import { describe, it, expect } from 'vitest'
import {
  buffettZone,
  formatRatio,
  formatTrillions,
  marketYearRange,
} from '../lib/macro-view'

/** 宏观巴菲特指数展示口径（纯函数，与图表渲染解耦）。 */
describe('宏观分析展示口径', () => {
  it('万亿美元格式保留两位小数', () => {
    expect(formatTrillions(68.93786621e12)).toBe('68.94 万亿美元')
    expect(formatTrillions(0.512e12)).toBe('0.51 万亿美元')
  })

  it('比例保留一位小数，缺失值为破折号', () => {
    expect(formatRatio(224.04)).toBe('224.0%')
    expect(formatRatio(79.54)).toBe('79.5%')
    expect(formatRatio(null)).toBe('—')
  })

  it('按经典巴菲特区间给出估值标签', () => {
    expect(buffettZone(null).label).toBe('数据缺失')
    expect(buffettZone(60).label).toBe('显著低估')
    expect(buffettZone(80).label).toBe('偏低')
    expect(buffettZone(100).label).toBe('合理')
    expect(buffettZone(125).label).toBe('偏高')
    expect(buffettZone(224).label).toBe('显著高估')
  })

  it('年度范围取首末年份', () => {
    expect(marketYearRange([
      { year: 2003, market_cap: 1, gdp: 1, ratio: 100 },
      { year: 2025, market_cap: 2, gdp: 1, ratio: 200 },
    ])).toBe('2003–2025')
    expect(marketYearRange([])).toBe('—')
  })
})
