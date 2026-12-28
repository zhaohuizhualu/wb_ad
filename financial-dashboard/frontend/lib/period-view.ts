/** 年度/季度切换纯函数：可用性、按钮文案、区间统计与有效数据选择。 */
import type { MetricPoint } from './api/analysis'

export interface PeriodAvailability {
  available: boolean
  reason: string
}

export type Period = 'annual' | 'quarterly'

/** 存在任一有效季度点才允许切换；NaN / null 不算数据。 */
export function periodAvailability(points: MetricPoint[], emptyReason: string): PeriodAvailability {
  const available = points.some((point) => point.value !== null && Number.isFinite(point.value))
  return { available, reason: available ? '' : emptyReason }
}

/** 核心季度表中至少一行在指定字段上有有效值，才允许切换季度视图。 */
export function coreQuarterlyAvailability<T extends Record<string, any>>(
  rows: T[],
  keys: string[],
  reason: string
): PeriodAvailability {
  const available = rows.some((row) =>
    keys.some((key) => row[key] !== null && row[key] !== undefined && Number.isFinite(Number(row[key])))
  )
  return { available, reason: available ? '' : reason }
}

/** 港股等半年度披露模式下按钮应显示「半年度」而非「季度」。 */
export function periodButtonLabel(rows: Array<{ period_type?: string }>): string {
  return rows.some((row) => row.period_type === 'half_year') ? '半年度' : '季度'
}

/** 图表标题旁的数据区间统计，跟随当前周期标签。 */
export function periodRangeText(points: MetricPoint[], period: Period): string {
  if (points.length === 0) return ''
  const first = period === 'quarterly' ? points[0].label || String(points[0].year) : String(points[0].year)
  const last = period === 'quarterly'
    ? points[points.length - 1].label || String(points[points.length - 1].year)
    : String(points[points.length - 1].year)
  const unit = period === 'quarterly' ? '个季度' : '个年度'
  return `数据区间 ${first}–${last} · 共 ${points.length} ${unit}`
}

/** 季度无数据时安全回退年度，避免图表闪烁或出现空轴。 */
export function resolvePeriodView(
  annual: MetricPoint[],
  quarterly: MetricPoint[],
  period: Period
): { points: MetricPoint[]; xKey: 'year' | 'label'; effectivePeriod: Period } {
  if (period === 'quarterly' && periodAvailability(quarterly, '').available) {
    return { points: quarterly, xKey: 'label', effectivePeriod: 'quarterly' }
  }
  return { points: annual, xKey: 'year', effectivePeriod: 'annual' }
}
