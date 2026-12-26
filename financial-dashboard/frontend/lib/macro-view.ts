import type { BuffettPoint } from '@/lib/api'

export interface BuffettZone {
  label: string
  tone: 'low' | 'fair' | 'high' | 'extreme' | 'na'
}

/** 万亿美元格式：统一口径下的市值与 GDP 展示单位。 */
export const formatTrillions = (usd: number): string =>
  `${(usd / 1e12).toFixed(2)} 万亿美元`

export const formatRatio = (ratio: number | null): string =>
  ratio === null || ratio === undefined ? '—' : `${ratio.toFixed(1)}%`

/** 经典巴菲特指数估值区间（仅作历史参照，不构成投资建议）。 */
export function buffettZone(ratio: number | null): BuffettZone {
  if (ratio === null || ratio === undefined) return { label: '数据缺失', tone: 'na' }
  if (ratio < 75) return { label: '显著低估', tone: 'low' }
  if (ratio < 90) return { label: '偏低', tone: 'low' }
  if (ratio <= 115) return { label: '合理', tone: 'fair' }
  if (ratio <= 135) return { label: '偏高', tone: 'high' }
  return { label: '显著高估', tone: 'extreme' }
}

/** 估值区间的标签配色：避开涨跌红绿语义，与蓝色资本视觉一致。 */
export const zoneBadgeClass = (tone: BuffettZone['tone']): string => ({
  low: 'bg-blue-100 text-blue-700',
  fair: 'bg-indigo-100 text-indigo-700',
  high: 'bg-amber-100 text-amber-700',
  extreme: 'bg-purple-100 text-purple-700',
  na: 'bg-gray-100 text-gray-500',
}[tone])

export const marketYearRange = (points: BuffettPoint[]): string =>
  points.length ? `${points[0].year}–${points[points.length - 1].year}` : '—'
