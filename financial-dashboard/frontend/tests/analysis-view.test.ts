/** 全站财务分析的展示纯函数口径。 */
import { describe, it, expect } from 'vitest'
import {
  filterCatalogMetrics,
  formatMetricValue,
  rankSeries,
  chartRowsFromSeries,
  statusLabel,
} from '@/lib/analysis-view'
import type { AnalysisMetricDefinition, MetricSeries } from '@/lib/api'

const metric = (key: string, label: string, extra: Partial<AnalysisMetricDefinition> = {}): AnalysisMetricDefinition => ({
  key,
  label,
  aliases: [],
  description: '',
  formula: '',
  unit: 'percent',
  category: '盈利',
  markets: [],
  status: 'ready',
  source: '东财',
  reason: '',
  coverage: { companies: 3, latest_year: 2025 },
  ...extra,
})

const series = (code: string, latest: number): MetricSeries => ({
  code,
  name: code,
  market: 'A股',
  latest_year: 2025,
  latest,
  points: [{ year: 2024, value: latest - 1 }, { year: 2025, value: latest }],
})

describe('filterCatalogMetrics', () => {
  const metrics = [
    metric('roe', '净资产收益率', { aliases: ['ROE'], category: '盈利', status: 'ready' }),
    metric('pe_ttm', '市盈率 TTM', { aliases: ['PE'], category: '估值', status: 'ready' }),
    metric('ev_ebitda', 'EV/EBITDA', { category: '估值', status: 'planned', reason: '依赖 EV' }),
  ]

  it('按名称/别名/key 大小写不敏感搜索', () => {
    expect(filterCatalogMetrics(metrics, 'ROE').map((m) => m.key)).toEqual(['roe'])
    expect(filterCatalogMetrics(metrics, '市盈率').map((m) => m.key)).toEqual(['pe_ttm'])
    expect(filterCatalogMetrics(metrics, 'ev_ebitda').map((m) => m.key)).toEqual(['ev_ebitda'])
  })

  it('按类别与状态组合筛选', () => {
    expect(filterCatalogMetrics(metrics, '', '估值').map((m) => m.key)).toEqual(['pe_ttm', 'ev_ebitda'])
    expect(filterCatalogMetrics(metrics, '', '', 'planned').map((m) => m.key)).toEqual(['ev_ebitda'])
    expect(filterCatalogMetrics(metrics, '', '估值', 'ready').map((m) => m.key)).toEqual(['pe_ttm'])
  })
})

describe('formatMetricValue', () => {
  it('按单位格式化数值', () => {
    expect(formatMetricValue(32.53, 'percent')).toBe('32.53%')
    expect(formatMetricValue(12.5, '倍')).toBe('12.50 倍')
    expect(formatMetricValue(1399, '天')).toBe('1,399 天')
    expect(formatMetricValue(65.66, '元/股', 'CNY')).toBe('¥65.66')
    expect(formatMetricValue(65.66, '元/股', 'USD')).toBe('$65.66')
    expect(formatMetricValue(1892.46, '亿元', 'HKD')).toBe('1,892.46 亿港元')
    expect(formatMetricValue(12.5008, '亿股')).toBe('12.50 亿股')
    expect(formatMetricValue(172054171890.91, 'currency', 'CNY')).toContain('亿元')
    expect(formatMetricValue(null, 'percent')).toBe('-')
  })
})

describe('rankSeries 与 chartRowsFromSeries', () => {
  const items = [series('A', 10), series('B', 30), series('C', 20)]

  it('按最新值降序排列', () => {
    expect(rankSeries(items).map((s) => s.code)).toEqual(['B', 'C', 'A'])
  })

  it('合并多个公司序列为按年度对齐的图表行', () => {
    const rows = chartRowsFromSeries(items.slice(0, 2))
    expect(rows).toEqual([
      { year: 2024, A: 9, B: 29 },
      { year: 2025, A: 10, B: 30 },
    ])
  })

  it('状态文案区分可查看与待接入', () => {
    expect(statusLabel('ready')).toBe('可查看')
    expect(statusLabel('planned')).toBe('待接入')
  })
})
