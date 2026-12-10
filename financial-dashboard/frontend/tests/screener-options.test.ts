import { describe, it, expect } from 'vitest'
import {
  CURRENT_YEAR,
  DEFAULT_FILTERS,
  GROSS_MARGIN_OPTIONS,
  NET_MARGIN_OPTIONS,
  REVENUE_YOY_OPTIONS,
  SCREENER_MARKETS,
  ratioOptions,
} from '@/lib/screener-options'

describe('筛选项档位', () => {
  it('毛利率档位为 10 ~ 100 十档', () => {
    expect(GROSS_MARGIN_OPTIONS).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
  })

  it('比率档位从 5 起、步长 4.5、共十档', () => {
    expect(ratioOptions(5, 4.5, 10)).toEqual([
      5, 9.5, 14, 18.5, 23, 27.5, 32, 36.5, 41, 45.5,
    ])
  })

  it('档位保留一位小数，消除累加误差', () => {
    // 业务里用的 4.5 与 5 都能被二进制精确表示，累加没有误差；
    // 但 ratioOptions 是通用函数，步长 0.1 会产生 0.30000000000000004，
    // 必须被舍入掉。用这条输入才能验证舍入逻辑真的存在。
    const opts = ratioOptions(0, 0.1, 4)
    expect(opts).toEqual([0, 0.1, 0.2, 0.3])
    expect(opts[3]).toBe(0.3)
  })

  it('4.5 步长在本业务取值下无浮点误差（用于说明上面那条为何需要别的输入）', () => {
    const opts = ratioOptions(5, 4.5, 10)
    expect(opts.every((v) => Math.round(v * 10) / 10 === v)).toBe(true)
  })

  it('净利率与营收同比共用同一套档位', () => {
    expect(NET_MARGIN_OPTIONS).toEqual(REVENUE_YOY_OPTIONS)
  })

  it('最后一档是 45.5 而非滑块上限 50（既有行为，见函数注释）', () => {
    expect(NET_MARGIN_OPTIONS[NET_MARGIN_OPTIONS.length - 1]).toBe(45.5)
  })

  it('count 为 0 时返回空数组', () => {
    expect(ratioOptions(5, 4.5, 0)).toEqual([])
  })
})

describe('默认筛选条件', () => {
  it('默认 A 股、2015 年起', () => {
    expect(DEFAULT_FILTERS.market).toBe('A股')
    expect(DEFAULT_FILTERS.startYear).toBe(2015)
  })

  it('默认阈值与档位首项一致（避免默认值落在刻度外）', () => {
    expect(Number(DEFAULT_FILTERS.grossMargin)).toBe(GROSS_MARGIN_OPTIONS[0])
    expect(Number(DEFAULT_FILTERS.netMargin)).toBe(NET_MARGIN_OPTIONS[0])
    expect(Number(DEFAULT_FILTERS.revenueYoy)).toBe(REVENUE_YOY_OPTIONS[0])
  })

  it('截止年份默认为空（表示不限制）', () => {
    expect(DEFAULT_FILTERS.endYear).toBe('')
  })

  it('市场列表顺序固定 A股→港股→美股', () => {
    expect([...SCREENER_MARKETS]).toEqual(['A股', '港股', '美股'])
  })

  it('CURRENT_YEAR 是合理年份', () => {
    expect(CURRENT_YEAR).toBeGreaterThan(2020)
    expect(CURRENT_YEAR).toBeLessThan(2100)
  })
})
