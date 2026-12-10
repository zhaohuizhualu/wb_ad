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
 */
export const currencyAxisFormatter = (value: number): string =>
  value >= 100000000
    ? (value / 100000000).toFixed(0) + '亿'
    : value >= 10000
    ? (value / 10000).toFixed(0) + '万'
    : String(value)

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
 */
export function buildSummaryCards(
  latest: CoreMetric | undefined,
  currency: string
): SummaryCard[] {
  if (!latest) return []

  return [
    {
      label: '营业收入（最新年度）',
      value: formatCurrency(latest.revenue, currency),
      growth: latest.revenue_yoy,
    },
    {
      label: '毛利润（最新年度）',
      value: formatCurrency(latest.gross_profit, currency),
      growth: latest.gross_profit_yoy,
    },
    {
      label: '净利润（最新年度）',
      value: formatCurrency(latest.net_profit, currency),
      growth: latest.net_profit_yoy,
    },
    { label: '毛利率（最新年度）', value: formatPercent(latest.gross_margin) },
    { label: '净利率（最新年度）', value: formatPercent(latest.net_margin) },
    {
      label: '自由现金流（最新年度）',
      value: formatCurrency(latest.free_cash_flow, currency),
    },
  ]
}
