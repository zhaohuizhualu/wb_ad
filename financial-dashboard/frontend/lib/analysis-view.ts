/** 全站财务分析的展示纯函数：过滤、格式化与图表数据对齐。 */
import { formatCurrency } from './format'
import type { AnalysisMetricDefinition, MetricSeries } from './api'

const CURRENCY_SYMBOL: Record<string, string> = {
  CNY: '¥', USD: '$', HKD: 'HK$',
}

const YI_UNIT: Record<string, string> = {
  CNY: '亿元', USD: '亿美元', HKD: '亿港元',
}

export const statusLabel = (status: string): string =>
  status === 'ready' ? '可查看' : '待接入'

/** 目录客户端即时过滤：名称、别名、key、公式、专业说明与白话解读任一命中即可。 */
export function filterCatalogMetrics(
  metrics: AnalysisMetricDefinition[],
  query = '',
  category = '',
  status = ''
): AnalysisMetricDefinition[] {
  const q = query.trim().toLowerCase()
  return metrics.filter((metric) => {
    if (category && metric.category !== category) return false
    if (status && metric.status !== status) return false
    if (!q) return true
    const haystack = [
      metric.key, metric.label, metric.formula, metric.description,
      metric.plain || '',
      ...(metric.aliases || []),
    ].join(' ').toLowerCase()
    return haystack.includes(q)
  })
}

/** 按指标声明的单位与公司原币格式化数值。 */
export function formatMetricValue(
  value: number | null | undefined,
  unit: string,
  currency = 'CNY'
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-'
  if (unit === 'currency') return formatCurrency(value, currency)
  if (unit === 'percent') return `${value.toFixed(2)}%`
  if (unit === '元/股') {
    return (CURRENCY_SYMBOL[currency] || '¥') + value.toFixed(2)
  }
  if (unit === '亿元') {
    return `${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${YI_UNIT[currency] || '亿元'}`
  }
  if (unit === '亿股') return `${value.toFixed(2)} 亿股`
  if (unit === '天') return `${Math.round(value).toLocaleString('zh-CN')} 天`
  if (unit === '倍') return `${value.toFixed(2)} 倍`
  return `${value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })} ${unit}`
}

/** 按最新值降序，便于跨公司对比排行。 */
export function rankSeries(series: MetricSeries[]): MetricSeries[] {
  return [...series].sort((a, b) => b.latest - a.latest || a.code.localeCompare(b.code))
}

/** 把多家公司的年度序列合并成 Recharts 按年度对齐的行。 */
export function chartRowsFromSeries(
  series: MetricSeries[]
): Array<Record<string, number>> {
  const byYear = new Map<number, Record<string, number>>()
  for (const item of series) {
    for (const point of item.points) {
      const row = byYear.get(point.year) || { year: point.year }
      row[item.code] = point.value
      byYear.set(point.year, row)
    }
  }
  return Array.from(byYear.values()).sort((a, b) => a.year - b.year)
}
