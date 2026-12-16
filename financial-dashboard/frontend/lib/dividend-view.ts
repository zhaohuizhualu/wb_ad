/**
 * 历年股息率的展示逻辑（纯函数，无 React / 无 I/O）。
 *
 * 口径在后端 domain/dividend.py，这里只做两件事：
 * 1. 判断市场是否支持（只有 A 股有历史分红数据源）；
 * 2. 把响应映射成图表数据，并区分「没分红(0)」与「算不出(null)」。
 */

import type { DividendYearPoint, DividendYieldResponse } from '@/lib/api'

const A_SHARE_SUFFIXES = ['.SH', '.SZ', '.BJ']

/** 只有 A 股有历史分红数据源；港美股返回空，页面据此不渲染图表。 */
export function isDividendSupported(code: string): boolean {
  const upper = code.toUpperCase()
  return A_SHARE_SUFFIXES.some((suffix) => upper.endsWith(suffix))
}

/** 映射为 Recharts 数据点；yield_pct 为 null 的项柱状图会自动跳过。 */
export function toChartData(response: DividendYieldResponse): DividendYearPoint[] {
  return response.series.map((point) => ({
    year: point.year,
    dividend: point.dividend,
    year_end_close: point.year_end_close,
    yield_pct: point.yield_pct,
    total_amount: point.total_amount,
  }))
}

/** 是否值得渲染图表：全 0 表示这家公司从未分红，画图无意义。 */
export function hasAnyYield(points: DividendYearPoint[]): boolean {
  return points.some(
    (point) => point.yield_pct !== 0 && (point.dividend > 0 || point.yield_pct !== null)
  )
}

/**
 * 页面入口：把接口响应转成「可渲染的图表数据」，不值得画时返回 null。
 * 页面只需 `const data = prepareDividendChart(resp)` 再 `{data && <Chart .../>}`，
 * 不必自己写业务判断。
 */
export function prepareDividendChart(
  response: DividendYieldResponse | null
): DividendYearPoint[] | null {
  if (!response || !response.supported) return null
  const points = toChartData(response)
  return hasAnyYield(points) ? points : null
}

/**
 * 分红总额图的页面入口（口径见 ADR 0010）。
 *
 * 与股息率图共用同一份 series，但判断标准独立：只要任何一年 total_amount>0
 * 就值得画。即使某年股息率为 null（没年末价、算不出比率），只要派了钱，
 * 总额仍要显示——两个口径互不牵连。
 */
export function prepareDividendAmountChart(
  response: DividendYieldResponse | null
): DividendYearPoint[] | null {
  if (!response || !response.supported) return null
  const points = toChartData(response)
  return points.some((p) => p.total_amount > 0) ? points : null
}
