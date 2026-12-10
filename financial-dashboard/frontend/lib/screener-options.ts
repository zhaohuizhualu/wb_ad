/**
 * 选股器的筛选项定义。
 *
 * 从 app/screener/page.tsx 抽出。抽出的直接原因：净利率与营收同比的
 * 档位生成是同一段代码复制两遍，改一处忘一处就会让两个滑块的刻度对不上。
 */

export const SCREENER_MARKETS = ['A股', '港股', '美股'] as const

/** 毛利率档位：10% ~ 100%，步长 10。 */
export const GROSS_MARGIN_OPTIONS: number[] = Array.from(
  { length: 10 },
  (_, i) => 10 + i * 10
)

/**
 * 比率档位：从 start 起、步长 step 的 count 个值，保留一位小数。
 *
 * 净利率与营收同比共用 （5% 起、步长 4.5、共 10 档 → 5 ~ 45.5）。
 * 注意最后一档是 45.5 而非滑块上限 50——滑块可以拖到 50，
 * 但刻度标记只到 45.5，这是既有行为，不是遗漏。
 */
export function ratioOptions(start: number, step: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => {
    const v = start + i * step
    return Math.round(v * 10) / 10
  })
}

export const NET_MARGIN_OPTIONS: number[] = ratioOptions(5, 4.5, 10)
export const REVENUE_YOY_OPTIONS: number[] = ratioOptions(5, 4.5, 10)

/** 当前年份，用于「截止年份」选择器的上界。 */
export const CURRENT_YEAR = new Date().getFullYear()

/**
 * 默认筛选条件。重置按钮与初始 state 共用同一份，避免两处漂移。
 *
 * 刻意不用 `as const`：那会把字段收窄成字面量类型（startYear: 2015），
 * useState 随之推断出 `SetStateAction<2015>`，滑块一改年份就类型报错。
 */
export const DEFAULT_FILTERS: {
  market: string
  startYear: number
  endYear: string
  grossMargin: string
  netMargin: string
  revenueYoy: string
} = {
  market: 'A股',
  startYear: 2015,
  endYear: '',
  grossMargin: '10',
  netMargin: '5',
  revenueYoy: '5',
}
