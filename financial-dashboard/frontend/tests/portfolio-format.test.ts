import { describe, expect, it } from 'vitest'
import {
  MARKET_OPTIONS,
  calcMarketValue,
  formatCurrency,
  formatNativeCurrency,
  formatNumber,
  formatShares,
  getMarketCurrency,
  getMarketRate,
  profitColor,
  round2,
} from '../lib/portfolio-format'
import type { PortfolioItem, PortfolioSummary } from '../lib/api'

/**
 * 持仓页的表格依赖这些函数：一个数字错位，用户看到的就是错的持仓市值。
 *
 * 这些函数与 lib/format.ts 的同名函数**实现不同**（此处固定小数位并补零），
 * 所以两边都要有测试，防止某次「统一格式」把其中一处的行为改掉。
 */

const item = (over: Partial<PortfolioItem> = {}): PortfolioItem =>
  ({ last_price: null, shares: null, ...over } as PortfolioItem)

describe('formatNumber', () => {
  it('空值显示短横线', () => {
    expect(formatNumber(null)).toBe('-')
  })

  it('默认两位小数并补零', () => {
    expect(formatNumber(1234.5)).toBe('1,234.50')
    expect(formatNumber(0)).toBe('0.00')
  })

  it('可指定小数位', () => {
    expect(formatNumber(1234.5678, 0)).toBe('1,235')
    expect(formatNumber(1234.5678, 3)).toBe('1,234.568')
  })

  it('负数保留符号', () => {
    expect(formatNumber(-1234.5)).toBe('-1,234.50')
  })
})

describe('formatShares', () => {
  it('整数千分位、不保留小数', () => {
    expect(formatShares(1234567)).toBe('1,234,567')
    expect(formatShares(100)).toBe('100')
  })

  it('空值为短横线', () => {
    expect(formatShares(null)).toBe('-')
  })
})

describe('formatCurrency', () => {
  it('亿级', () => {
    expect(formatCurrency(1_0000_0000)).toBe('¥1.00亿')
    expect(formatCurrency(2_5000_0000, 'HK$')).toBe('HK$2.50亿')
  })

  it('万级', () => {
    expect(formatCurrency(1_0000)).toBe('¥1.00万')
    expect(formatCurrency(123456)).toBe('¥12.35万')
  })

  it('万以下带千分位', () => {
    expect(formatCurrency(9999)).toBe('¥9,999.00')
  })

  it('空值与负数', () => {
    expect(formatCurrency(null)).toBe('-')
    expect(formatCurrency(-500)).toBe('-¥500.00')
    expect(formatCurrency(-123456)).toBe('-¥12.35万')
    expect(formatCurrency(-2_5000_0000, 'HK$')).toBe('-HK$2.50亿')
  })
})

describe('profitColor', () => {
  it('红涨绿跌（中国习惯）', () => {
    expect(profitColor(1)).toContain('red')
    expect(profitColor(-1)).toContain('green')
    expect(profitColor(0)).toContain('red')
  })

  it('空值为灰色', () => {
    expect(profitColor(null)).toContain('gray')
  })
})

describe('calcMarketValue', () => {
  it('价格 × 股数', () => {
    expect(calcMarketValue(item({ last_price: 10, shares: 100 }))).toBe(1000)
  })

  it('任一项缺失返回 null', () => {
    expect(calcMarketValue(item({ last_price: 10, shares: null }))).toBeNull()
    expect(calcMarketValue(item({ last_price: null, shares: 100 }))).toBeNull()
  })
})

describe('getMarketRate', () => {
  const summary = {
    exchange_rates: { USD_CNY: 7.2, HKD_CNY: 0.92 },
  } as PortfolioSummary

  it('港股用 HKD_CNY、美股用 USD_CNY', () => {
    expect(getMarketRate('港股', summary)).toBe(0.92)
    expect(getMarketRate('美股', summary)).toBe(7.2)
  })

  it('A 股与无汇率信息时为 1.0', () => {
    expect(getMarketRate('A股', summary)).toBe(1.0)
    expect(getMarketRate('美股', null)).toBe(1.0)
  })

  it('汇率缺失时回落 1.0 而不是 NaN', () => {
    expect(getMarketRate('美股', { exchange_rates: {} } as PortfolioSummary)).toBe(1.0)
  })
})

describe('getMarketCurrency', () => {
  it('按市场给出符号', () => {
    expect(getMarketCurrency('港股')).toBe('HK$')
    expect(getMarketCurrency('美股')).toBe('US$')
    expect(getMarketCurrency('A股')).toBe('¥')
    expect(getMarketCurrency('未知')).toBe('¥')
  })
})

describe('formatNativeCurrency', () => {
  it('只做千分位，不换算', () => {
    expect(formatNativeCurrency(1234.5, '美股')).toBe('1,234.50')
  })

  it('空值为短横线', () => {
    expect(formatNativeCurrency(null, '美股')).toBe('-')
  })
})

describe('round2 / MARKET_OPTIONS', () => {
  it('保留两位小数', () => {
    expect(round2(1.005)).toBe(1.0)
    expect(round2(1.2345)).toBe(1.23)
    expect(round2(1.235)).toBe(1.24)
  })

  it('市场选项固定为三个', () => {
    expect(MARKET_OPTIONS).toEqual(['A股', '港股', '美股'])
  })
})
