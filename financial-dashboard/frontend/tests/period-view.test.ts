import { describe, it, expect } from 'vitest'
import {
  periodAvailability,
  periodButtonLabel,
  periodRangeText,
  resolvePeriodView,
} from '@/lib/period-view'
import type { MetricPoint } from '@/lib/api/analysis'

const annual: MetricPoint[] = [
  { year: 2023, value: 10 },
  { year: 2024, value: 12 },
]
const quarterly: MetricPoint[] = [
  { label: '2024Q1', year: 2024, value: 3 },
  { label: '2024Q2', year: 2024, value: 4 },
]

describe('年度/季度切换纯函数', () => {
  it('按是否存在有效季度点判定按钮可用性与原因', () => {
    expect(periodAvailability(quarterly, '暂无季度数据')).toEqual({ available: true, reason: '' })
    expect(periodAvailability([], '暂无季度数据')).toEqual({
      available: false,
      reason: '暂无季度数据',
    })
    expect(periodAvailability([{ label: '2024Q1', year: 2024, value: NaN }], '暂无季度数据').available)
      .toBe(false)
  })

  it('混合半年度披露时按钮显示「半年度」', () => {
    expect(periodButtonLabel([{ period_type: 'half_year' }])).toBe('半年度')
    expect(periodButtonLabel([{ period_type: 'quarter' }])).toBe('季度')
    expect(periodButtonLabel([])).toBe('季度')
  })

  it('区间文案跟随当前周期的标签', () => {
    expect(periodRangeText(annual, 'annual')).toContain('2023–2024')
    expect(periodRangeText(annual, 'annual')).toContain('2 个年度')
    expect(periodRangeText(quarterly, 'quarterly')).toContain('2024Q1–2024Q2')
    expect(periodRangeText(quarterly, 'quarterly')).toContain('2 个季度')
    expect(periodRangeText([], 'quarterly')).toBe('')
  })

  it('切换到季度时使用季度点与 label 轴；无季度点时安全回退年度', () => {
    expect(resolvePeriodView(annual, quarterly, 'quarterly')).toEqual({
      points: quarterly,
      xKey: 'label',
      effectivePeriod: 'quarterly',
    })
    expect(resolvePeriodView(annual, [], 'quarterly')).toEqual({
      points: annual,
      xKey: 'year',
      effectivePeriod: 'annual',
    })
    expect(resolvePeriodView(annual, quarterly, 'annual').xKey).toBe('year')
  })
})
