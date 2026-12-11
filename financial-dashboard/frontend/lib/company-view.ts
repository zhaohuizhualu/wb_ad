import { formatCurrency, formatPercent } from '@/lib/format'
import type { CoreMetric } from '@/lib/api'

/**
 * 公司详情页的纯展示计算。
 *
 * 从 app/company/[code]/page.tsx 抽出。这些函数决定了页面上每个数字的
 * 字符串形态，此前埋在 600 行的组件里，无法单独验证。
 */

/** 同比区间文案：单值不加范围号。 */
export function yoyRange(min: number, max: number): string {
  if (min === max) return min + '%'
  return min + '% ~ ' + max + '%'
}

/** 同比配色：遵循国内习惯，负增长显绿。 */
export function yoyColor(min: number): string {
  return min < 0 ? 'text-green-600' : 'text-red-600'
}

/**
 * 图表 Y 轴金额缩写。
 *
 * 注意这里用 toFixed(0)：轴刻度只求量级可辨，保留小数会让轴标签挤在一起。
 * 与 lib/format.ts 的 formatCurrency 是两套口径，不要合并。
 *
 * 负数按绝对值判断量级，再补回符号：亏损公司的 Y 轴下界会落到负区，
 * 若用带符号的值直接比较阈值会跳过缩写、显示成 -1500000000 撑爆轴标签区
 * （ADR 0006 缺陷 1）。
 */
export const currencyAxisFormatter = (value: number): string => {
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 100000000) return sign + (abs / 100000000).toFixed(0) + '亿'
  if (abs >= 10000) return sign + (abs / 10000).toFixed(0) + '万'
  return String(value)
}

export type SummaryCard = {
  label: string
  value: string
  /** 只有营收/毛利/净利三项有同比，比率类指标刻意留空 */
  growth?: number | null
}

/**
 * 是否渲染年度增速图。
 *
 * 只检查 revenue_yoy，不看 net_profit_yoy——这是原有行为，不是遗漏：
 * 营收同比普遍可得，净利同比在亏损转盈利的年份没有意义（除零或符号翻转），
 * 用它做门会让有价值的图被藏起来。
 */
export function hasAnyYoy(metrics: CoreMetric[]): boolean {
  return metrics.some(
    (m) => m.revenue_yoy !== null && m.revenue_yoy !== undefined
  )
}

/**
 * 首页六张汇总卡。
 *
 * 只取最后一个年度（metrics 已按旧→新排列）。没有任何年度数据时返回空数组，
 * 由调用方渲染「暂无数据」占位。
 *
 * 标签带出该指标的真实年份，而非笼统写「最新年度」：数据停留在旧年份时
 * （退市 / 停止披露），不能让用户误以为是当期数据（ADR 0006 缺陷 3）。
 */
export function buildSummaryCards(
  latest: CoreMetric | undefined,
  currency: string
): SummaryCard[] {
  if (!latest) return []
  const year = latest.year + '年度'

  return [
    {
      label: '营业收入（' + year + '）',
      value: formatCurrency(latest.revenue, currency),
      growth: latest.revenue_yoy,
    },
    {
      label: '毛利润（' + year + '）',
      value: formatCurrency(latest.gross_profit, currency),
      growth: latest.gross_profit_yoy,
    },
    {
      label: '净利润（' + year + '）',
      value: formatCurrency(latest.net_profit, currency),
      growth: latest.net_profit_yoy,
    },
    { label: '毛利率（' + year + '）', value: formatPercent(latest.gross_margin) },
    { label: '净利率（' + year + '）', value: formatPercent(latest.net_margin) },
    {
      label: '自由现金流（' + year + '）',
      value: formatCurrency(latest.free_cash_flow, currency),
    },
  ]
}
