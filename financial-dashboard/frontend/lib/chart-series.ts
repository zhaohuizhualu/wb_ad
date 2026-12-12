/**
 * 图表指标多选的状态逻辑（纯函数，无 React 依赖）。
 *
 * 交互语义（用户确认）：
 * - 初始三项全显示；
 * - 点某一项 → 若当前是全选态，收敛为「只看这一项」；若是部分选择态，
 *   则在该项上 toggle（已选则移除、未选则加入）；
 * - 删到 0 项时回到全选，避免出现空白图；
 * - 「全部显示」按钮直接复位到全选。
 *
 * 用数组而非 Set：序列化/比较简单，且渲染顺序恒定按 `allKeys`，
 * 与点击先后无关。
 */

export type SeriesKey = string

/** 三张财务图的共同指标定义：key 对应数据字段，color 与图例色块一致。 */
export const SERIES_ITEMS: { key: string; name: string; color: string }[] = [
  { key: 'revenue', name: '营业收入', color: '#ef4444' },
  { key: 'gross_profit', name: '毛利润', color: '#f59e0b' },
  { key: 'net_profit', name: '净利润', color: '#3b82f6' },
]

export const SERIES_KEYS: string[] = SERIES_ITEMS.map((item) => item.key)

/** 判断是否处于全选态（集合相等，与顺序无关）。 */
export function isAllSelected(selected: SeriesKey[], allKeys: SeriesKey[]): boolean {
  return (
    selected.length === allKeys.length &&
    allKeys.every((key) => selected.includes(key))
  )
}

/** 返回全选集合的新数组（不复用入参引用，避免调用方误改常量）。 */
export function selectAll(allKeys: SeriesKey[]): SeriesKey[] {
  return [...allKeys]
}

/** 点击某个图例项后的新选中集合。 */
export function toggleSeries(
  selected: SeriesKey[],
  key: SeriesKey,
  allKeys: SeriesKey[]
): SeriesKey[] {
  if (!allKeys.includes(key)) return selected

  let next: SeriesKey[]
  if (isAllSelected(selected, allKeys)) {
    // 全选态下点单项 → 收敛为只看该项
    next = [key]
  } else {
    // 部分选择态 → toggle
    next = selected.includes(key)
      ? selected.filter((item) => item !== key)
      : [...selected, key]
  }

  // 删空则回到全选，避免空白图
  if (next.length === 0) return selectAll(allKeys)

  // 顺序恒定按 allKeys，与点击先后无关
  return allKeys.filter((item) => next.includes(item))
}
