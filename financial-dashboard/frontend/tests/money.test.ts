import { describe, expect, it } from 'vitest'
import { currencyName, currencySymbol, dualCurrencyLabel, formatBigMoney } from '../lib/money'

/**
 * money.ts 是全站货币展示的唯一入口。
 * 这里重点锁两类风险：
 * 1. 亿/万亿的进位边界（差一个数量级，页面就会显示错 10 倍的金额）
 * 2. 财报币种与交易币种不同时的标注（PDD 财报 CNY、交易 USD 是真实场景）
 */
describe('currencyName / currencySymbol', () => {
  it('三种币种的中文名与符号', () => {
    expect(currencyName('CNY')).toBe('人民币')
    expect(currencyName('USD')).toBe('美元')
    expect(currencyName('HKD')).toBe('港元')
    expect(currencySymbol('CNY')).toBe('¥')
    expect(currencySymbol('USD')).toBe('$')
    expect(currencySymbol('HKD')).toBe('HK$')
  })

  it('缺省与未知币种回落人民币', () => {
    expect(currencyName(null)).toBe('人民币')
    expect(currencyName('JPY')).toBe('人民币')
    expect(currencySymbol(undefined)).toBe('¥')
  })
})

describe('formatBigMoney', () => {
  it('空值显示短横线', () => {
    expect(formatBigMoney(null, 'CNY')).toBe('-')
    expect(formatBigMoney(undefined, 'USD')).toBe('-')
  })

  it('万亿级别单独处理', () => {
    expect(formatBigMoney(1.5e12, 'CNY')).toBe('1.50 万亿元')
    expect(formatBigMoney(2e12, 'USD')).toBe('2.00 万亿美元')
  })

  it('亿级保留一位小数并做千分位', () => {
    expect(formatBigMoney(1.2345e11, 'CNY')).toBe('1,234.5 亿元')
  })

  it('万级用「万」单位', () => {
    expect(formatBigMoney(3.5e4, 'CNY')).toBe('3.5 万元')
  })

  it('万以下直接输出两位小数，不带单位', () => {
    expect(formatBigMoney(9999, 'CNY')).toBe('9999.00')
  })

  it('亿与万亿的进位边界不串档', () => {
    // 9.999e11 仍是亿级；1e12 才进入万亿级
    expect(formatBigMoney(9.99e11, 'CNY')).toContain('亿元')
    expect(formatBigMoney(1e12, 'CNY')).toContain('万亿元')
  })

  it('负数按绝对值选单位', () => {
    expect(formatBigMoney(-1.5e12, 'CNY')).toContain('万亿元')
  })
})

describe('dualCurrencyLabel', () => {
  it('同币种只显示一个名字', () => {
    expect(dualCurrencyLabel('CNY', 'CNY')).toBe('人民币')
    expect(dualCurrencyLabel()).toBe('人民币')
  })

  it('币种不同时同时标注市值与财务', () => {
    const label = dualCurrencyLabel('CNY', 'USD')
    expect(label).toContain('美元')
    expect(label).toContain('人民币')
    expect(label).toContain('市值')
    expect(label).toContain('财务')
  })
})
