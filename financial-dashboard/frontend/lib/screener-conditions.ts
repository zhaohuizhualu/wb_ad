/**
 * 股票筛选：可选条件注册表 + 预设套餐。
 *
 * 页面上不再把所有滑块平铺出来，而是：
 *   1. 顶部套餐一键填入一组条件（下面预设）
 *   2. 空白条件窗口按需「添加筛选条件」，已选条件可逐条删除
 *
 * 条件 key 与后端 /api/screener 的 query 参数同名（xxx_min），
 * metric 与结果行 metrics 字典的键同名，便于结果表动态出列。
 */

export interface ScreenerConditionField {
  /** 与后端 query 参数同名，如 gross_margin_min */
  key: string
  /** 与结果行 metrics 的键同名，如 gross_margin */
  metric: string
  label: string
  suffix: string
  /** 添加条件面板里的一句话说明 */
  hint: string
  group: string
  min: number
  max: number
  step: number
  defaultValue: number
}

/** 可选条件全集（页面不直接平铺，通过「添加筛选条件」按需加入）。 */
export const CONDITION_FIELDS: ScreenerConditionField[] = [
  {
    key: 'gross_margin_min', metric: 'gross_margin', label: '毛利率均值', suffix: '%',
    hint: '每 100 元营收留下多少毛利', group: '盈利能力',
    min: 0, max: 100, step: 5, defaultValue: 30,
  },
  {
    key: 'net_margin_min', metric: 'net_margin', label: '净利率均值', suffix: '%',
    hint: '每 100 元营收最终赚到多少净利', group: '盈利能力',
    min: 0, max: 100, step: 5, defaultValue: 10,
  },
  {
    key: 'roe_min', metric: 'roe', label: 'ROE 均值', suffix: '%',
    hint: '股东每投入 100 元一年赚回多少', group: '盈利能力',
    min: 0, max: 50, step: 1, defaultValue: 15,
  },
  {
    key: 'eps_min', metric: 'eps', label: '每股收益均值', suffix: '元',
    hint: '摊到每股能赚多少钱', group: '盈利能力',
    min: 0, max: 20, step: 0.5, defaultValue: 1,
  },
  {
    key: 'revenue_yoy_min', metric: 'revenue_yoy', label: '营收同比均值', suffix: '%',
    hint: '营业收入每年平均增长多少', group: '成长能力',
    min: -20, max: 100, step: 5, defaultValue: 10,
  },
  {
    key: 'net_profit_yoy_min', metric: 'net_profit_yoy', label: '净利同比均值', suffix: '%',
    hint: '净利润每年平均增长多少', group: '成长能力',
    min: -20, max: 100, step: 5, defaultValue: 10,
  },
  {
    key: 'ocf_per_share_min', metric: 'ocf_per_share', label: '每股经营现金流均值', suffix: '元',
    hint: '每股真正收回的经营现金', group: '现金流',
    min: -5, max: 20, step: 0.5, defaultValue: 0.5,
  },
  {
    key: 'dividend_yield_min', metric: 'dividend_yield', label: '最新股息率', suffix: '%',
    hint: '按最新数据一年的现金分红回报', group: '股东回报',
    min: 0, max: 10, step: 0.5, defaultValue: 3,
  },
]

export const CONDITION_GROUPS = ['盈利能力', '成长能力', '现金流', '股东回报']

export interface ScreenerPreset {
  id: string
  name: string
  tagline: string
  /** 条件 key → 阈值（下限） */
  conditions: Record<string, number>
}

/** 顶部一键套餐：点击后填入条件并直接开始筛选。 */
export const SCREENER_PRESETS: ScreenerPreset[] = [
  {
    id: 'quality',
    name: '质量型',
    tagline: '赚钱能力强、资本回报高',
    conditions: { gross_margin_min: 30, net_margin_min: 10, roe_min: 15 },
  },
  {
    id: 'growth',
    name: '成长型',
    tagline: '营收和利润持续扩张',
    conditions: { revenue_yoy_min: 10, net_profit_yoy_min: 10, roe_min: 10 },
  },
  {
    id: 'dividend',
    name: '红利型',
    tagline: '高股息，且盈利撑得住',
    conditions: { dividend_yield_min: 3, net_margin_min: 10, roe_min: 10 },
  },
  {
    id: 'cashcow',
    name: '现金牛型',
    tagline: '利润背后有真金白银',
    conditions: { ocf_per_share_min: 0.5, net_margin_min: 10, gross_margin_min: 25 },
  },
]

export type ConditionSelection = Record<string, number>

export function getConditionField(key: string): ScreenerConditionField | undefined {
  return CONDITION_FIELDS.find((f) => f.key === key)
}

/** 30 → "30%"，0.5 → "0.5 元"。 */
export function formatConditionValue(field: ScreenerConditionField, value: number): string {
  return field.suffix === '%' ? `${value}%` : `${value} ${field.suffix}`
}

/** 条件摘要： "毛利率均值 ≥ 30% · 净利率均值 ≥ 10%"。 */
export function conditionSummary(selection: ConditionSelection): string {
  return selectedFields(selection)
    .map(({ field, value }) => `${field.label} ≥ ${formatConditionValue(field, value)}`)
    .join(' · ')
}

/** 按注册表顺序返回已选字段与当前值；未知 key 忽略。 */
export function selectedFields(
  selection: ConditionSelection,
): { field: ScreenerConditionField; value: number }[] {
  return CONDITION_FIELDS
    .filter((field) => selection[field.key] !== undefined)
    .map((field) => ({ field, value: selection[field.key] }))
}

/** 套餐条件副本（避免页面改动污染常量定义）。 */
export function applyPreset(preset: ScreenerPreset): ConditionSelection {
  return { ...preset.conditions }
}

export function isPresetActive(preset: ScreenerPreset, selection: ConditionSelection): boolean {
  const presetKeys = Object.keys(preset.conditions)
  const selectionKeys = Object.keys(selection)
  if (presetKeys.length !== selectionKeys.length) return false
  return presetKeys.every((key) => selection[key] === preset.conditions[key])
}

/** 加入一个条件（使用该字段默认值）；已存在或未知 key 时原样返回副本。 */
export function addCondition(selection: ConditionSelection, key: string): ConditionSelection {
  const field = getConditionField(key)
  if (!field || selection[key] !== undefined) return { ...selection }
  return { ...selection, [key]: field.defaultValue }
}

export function removeCondition(selection: ConditionSelection, key: string): ConditionSelection {
  const next = { ...selection }
  delete next[key]
  return next
}

function matchesQuery(field: ScreenerConditionField, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [field.key, field.metric, field.label, field.hint, field.group]
    .join(' ')
    .toLowerCase()
    .includes(q)
}

/** 添加条件面板的搜索：匹配中文名、说明、分组与英文 key。 */
export function filterConditionFields(query: string): ScreenerConditionField[] {
  return CONDITION_FIELDS.filter((field) => matchesQuery(field, query))
}

/** 按分组聚合（保持注册表分组顺序），空组不返回。 */
export function groupConditionFields(
  fields: ScreenerConditionField[],
): { group: string; fields: ScreenerConditionField[] }[] {
  return CONDITION_GROUPS
    .map((group) => ({ group, fields: fields.filter((f) => f.group === group) }))
    .filter((g) => g.fields.length > 0)
}
