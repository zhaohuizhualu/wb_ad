import { describe, expect, it } from 'vitest'
import {
  formatCurrency,
  formatCurrencyName,
  formatGrowth,
  formatNumber,
  formatPercent,
  growthColor,
} from '../lib/format'

/**
 * 格式化函数的输出会直接出现在页面上，错一位就是用户看到的数字错。
 * 这里锁的是「边界值」与「单位换算」两类最容易被顺手优化搞坏的地方。
 */
describe('formatNumber', () => {
  it('空值统一显示为短横线', () => {
    expect(formatNumber(null)).toBe('-')
    expect(formatNumber(undefined)).toBe('-')
  })

  it('千分位分隔', () => {
    expect(formatNumber(1234567)).toBe('1,234,567')
    expect(formatNumber(0)).toBe('0')
  })

  it('负数保留符号', () => {
    expect(formatNumber(-1000)).toBe('-1,000')
  })
})

describe('formatCurrency', () => {
  it('空值显示短横线', () => {
    expect(formatCurrency(null)).toBe('-')
  })

  it('超过一亿用「亿」为单位', () => {
    expect(formatCurrency(1_0000_0000, 'CNY')).toBe('1.00 亿元')
    expect(formatCurrency(2_5000_0000, 'CNY')).toBe('2.50 亿元')
  })

  it('不足一亿用「万」为单位', () => {
    expect(formatCurrency(1_0000, 'CNY')).toBe('1.00 万元')
    expect(formatCurrency(1234, 'CNY')).toBe('0.12 万元')
  })

  it('币种决定单位文案', () => {
    expect(formatCurrency(1_0000_0000, 'USD')).toBe('1.00 亿美元')
    expect(formatCurrency(1_0000_0000, 'HKD')).toBe('1.00 亿港元')
  })

  it('未知币种回落人民币单位', () => {
    expect(formatCurrency(1_0000_0000, 'JPY')).toBe('1.00 亿元')
  })

  it('负数按绝对值判定单位，符号保留', () => {
    expect(formatCurrency(-1_0000_0000, 'CNY')).toBe('-1.00 亿元')
  })
})

describe('formatPercent / formatGrowth', () => {
  it('固定两位小数', () => {
    expect(formatPercent(12.345)).toBe('12.35%')
    expect(formatPercent(0)).toBe('0.00%')
  })

  it('空值为短横线', () => {
    expect(formatPercent(null)).toBe('-')
    expect(formatGrowth(null)).toBe('-')
  })

  it('增长率正数带加号、负数不带', () => {
    expect(formatGrowth(5)).toBe('+5.00%')
    expect(formatGrowth(-5)).toBe('-5.00%')
    expect(formatGrowth(0)).toBe('0.00%')
  })
})

describe('growthColor', () => {
  // 中国股市习惯：红涨绿跌，与欧美相反
  it('上涨用红色、下跌用绿色', () => {
    expect(growthColor(1)).toContain('red')
    expect(growthColor(-1)).toContain('green')
  })

  it('零值按上涨处理', () => {
    expect(growthColor(0)).toContain('red')
  })

  it('空值为灰色', () => {
    expect(growthColor(null)).toContain('gray')
  })
})

describe('formatCurrencyName', () => {
  it('常用币种中文名', () => {
    expect(formatCurrencyName('CNY')).toBe('人民币')
    expect(formatCurrencyName('USD')).toBe('美元')
    expect(formatCurrencyName('HKD')).toBe('港元')
  })

  it('缺省与未知值回落人民币', () => {
    expect(formatCurrencyName(null)).toBe('人民币')
    expect(formatCurrencyName(undefined)).toBe('人民币')
    expect(formatCurrencyName('JPY')).toBe('人民币')
  })
})
