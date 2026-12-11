import { describe, it, expect } from 'vitest'
import {
  buildSummaryCards,
  currencyAxisFormatter,
  hasAnyYoy,
  yoyColor,
  yoyRange,
} from '@/lib/company-view'
import type { CoreMetric } from '@/lib/api'

const metric = (over: Partial<CoreMetric> = {}): CoreMetric =>
  ({
    year: 2024,
    revenue: 100000000,
    gross_profit: 40000000,
    net_profit: 20000000,
    revenue_yoy: 12.5,
    gross_profit_yoy: 10,
    net_profit_yoy: 8,
    gross_margin: 40,
    net_margin: 20,
    free_cash_flow: 15000000,
    ...over,
  } as unknown as CoreMetric)

describe('yoyRange', () => {
  it('单值不加范围号', () => {
    expect(yoyRange(15, 15)).toBe('15%')
  })

  it('区间用 ~ 连接', () => {
    expect(yoyRange(-5, 12)).toBe('-5% ~ 12%')
  })

  it('两端都为负也正确拼接', () => {
    expect(yoyRange(-20, -5)).toBe('-20% ~ -5%')
  })
})

describe('yoyColor', () => {
  it('负增长显示绿色（国内习惯）', () => {
    expect(yoyColor(-0.1)).toBe('text-green-600')
  })

  it('零与正增长显示红色', () => {
    expect(yoyColor(0)).toBe('text-red-600')
    expect(yoyColor(3.2)).toBe('text-red-600')
  })
})

describe('currencyAxisFormatter', () => {
  it('亿级取整并加「亿」', () => {
    expect(currencyAxisFormatter(123456789)).toBe('1亿')
  })

  it('万级取整并加「万」', () => {
    expect(currencyAxisFormatter(56789)).toBe('6万')
  })

  it('万以下原样输出', () => {
    expect(currencyAxisFormatter(9999)).toBe('9999')
    expect(currencyAxisFormatter(0)).toBe('0')
  })

  it('负值按绝对值缩写并保留符号（修复 ADR 0006 缺陷 1）', () => {
    expect(currencyAxisFormatter(-50000)).toBe('-5万')
    expect(currencyAxisFormatter(-1500000000)).toBe('-15亿')
    expect(currencyAxisFormatter(-9999)).toBe('-9999')
  })
})

describe('buildSummaryCards', () => {
  it('没有最新年度时返回空数组', () => {
    expect(buildSummaryCards(undefined, 'CNY')).toEqual([])
  })

  it('固定产出六张卡，顺序固定，标签带真实年份（修复 ADR 0006 缺陷 3）', () => {
    const cards = buildSummaryCards(metric({ year: 2022 }), 'CNY')
    expect(cards).toHaveLength(6)
    expect(cards.map((c) => c.label)).toEqual([
      '营业收入（2022年度）',
      '毛利润（2022年度）',
      '净利润（2022年度）',
      '毛利率（2022年度）',
      '净利率（2022年度）',
      '自由现金流（2022年度）',
    ])
  })

  it('年份来自传入指标而非当前日期（陈旧数据不冒充最新）', () => {
    const cards = buildSummaryCards(metric({ year: 2019 }), 'CNY')
    expect(cards[0].label).toBe('营业收入（2019年度）')
  })

  it('只有前三张带同比', () => {
    const cards = buildSummaryCards(metric(), 'CNY')
    expect(cards[0].growth).toBe(12.5)
    expect(cards[1].growth).toBe(10)
    expect(cards[2].growth).toBe(8)
    expect(cards[3].growth).toBeUndefined()
    expect(cards[4].growth).toBeUndefined()
    expect(cards[5].growth).toBeUndefined()
  })

  it('毛利率与净利率各自取对字段（两者数值不同才能区分）', () => {
    // 造两个不同的值：毛利率 40 / 净利率 20。
    // 若实现把 gross_margin 写成 net_margin，两者会一起变成 20.00%。
    const cards = buildSummaryCards(metric({ gross_margin: 40, net_margin: 20 }), 'CNY')
    expect(cards[3].value).toBe('40.00%')
    expect(cards[4].value).toBe('20.00%')
  })

  it('币种影响金额单位文案', () => {
    const cny = buildSummaryCards(metric({ revenue: 100000000 }), 'CNY')
    const usd = buildSummaryCards(metric({ revenue: 100000000 }), 'USD')
    expect(cny[0].value).toContain('亿元')
    expect(usd[0].value).toContain('亿美元')
  })

  it('同比为 null 时保留字段但不渲染（交由组件判断）', () => {
    const cards = buildSummaryCards(metric({ revenue_yoy: null as never }), 'CNY')
    expect(cards[0].growth).toBeNull()
  })
})

describe('hasAnyYoy', () => {
  it('全部为空时不渲染增速图', () => {
    expect(hasAnyYoy([metric({ revenue_yoy: null as never })])).toBe(false)
  })

  it('任一年度有值就渲染', () => {
    expect(
      hasAnyYoy([
        metric({ revenue_yoy: null as never }),
        metric({ revenue_yoy: 5 }),
      ])
    ).toBe(true)
  })

  it('只看 revenue_yoy：仅净利同比有值时也返回 false（保持原行为）', () => {
    expect(
      hasAnyYoy([metric({ revenue_yoy: null as never, net_profit_yoy: 30 })])
    ).toBe(false)
  })

  it('空数组返回 false', () => {
    expect(hasAnyYoy([])).toBe(false)
  })
})
