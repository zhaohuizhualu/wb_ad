import { describe, it, expect } from 'vitest'
import {
  availableMetricOptions,
  addMetricSelection,
  removeMetricSelection,
  metricLabel,
} from '../lib/metric-center'
import type { MetricDefinition } from '../lib/api'

const metric = (key: string, label: string): MetricDefinition => ({
  key,
  label,
  description: '',
  unit: 'percent',
  category: '分红',
  scope: 'annual',
  default: false,
  markets: ['A股'],
})

describe('metric-center 纯函数', () => {
  const metrics = [metric('dividend_yield', '历年股息率'), metric('dividend_amount', '历年分红总额')]

  it('availableMetricOptions 过滤已加载指标并保持原顺序', () => {
    expect(availableMetricOptions(metrics, ['dividend_yield']).map((m) => m.key)).toEqual([
      'dividend_amount',
    ])
    expect(availableMetricOptions(metrics, [])).toHaveLength(2)
  })

  it('addMetricSelection 追加并去重，不修改原数组', () => {
    const original = ['dividend_yield']
    const next = addMetricSelection(original, 'dividend_amount')
    expect(next).toEqual(['dividend_yield', 'dividend_amount'])
    expect(original).toEqual(['dividend_yield'])
    expect(addMetricSelection(original, 'dividend_yield')).toEqual(['dividend_yield'])
  })

  it('removeMetricSelection 移除指定 key 且不修改原数组', () => {
    const original = ['dividend_yield', 'dividend_amount']
    expect(removeMetricSelection(original, 'dividend_yield')).toEqual(['dividend_amount'])
    expect(removeMetricSelection(original, 'unknown')).toEqual(original)
    expect(original).toHaveLength(2)
  })

  it('metricLabel 命中目录返回名称，否则回退 key', () => {
    expect(metricLabel(metrics, 'dividend_yield')).toBe('历年股息率')
    expect(metricLabel(metrics, 'legacy_metric')).toBe('legacy_metric')
  })
})
