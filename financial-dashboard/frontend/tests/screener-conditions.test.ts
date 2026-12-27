import { describe, it, expect } from 'vitest'
import {
  CONDITION_FIELDS,
  SCREENER_PRESETS,
  getConditionField,
  applyPreset,
  addCondition,
  removeCondition,
  isPresetActive,
  selectedFields,
  formatConditionValue,
  filterConditionFields,
  groupConditionFields,
  conditionSummary,
} from '@/lib/screener-conditions'

/** 快速造一个字段用的合法值。 */
function validValue(field: (typeof CONDITION_FIELDS)[number]) {
  return Math.min(Math.max(field.defaultValue, field.min), field.max)
}

describe('筛选条件注册表', () => {
  it('包含 8 个可选择条件，key 唯一且与后端参数同名', () => {
    expect(CONDITION_FIELDS.length).toBe(8)
    const keys = CONDITION_FIELDS.map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys).toEqual([
      'gross_margin_min', 'net_margin_min', 'roe_min', 'eps_min',
      'revenue_yoy_min', 'net_profit_yoy_min', 'ocf_per_share_min', 'dividend_yield_min',
    ])
  })

  it('每个字段的默认值落在自身范围与步长内', () => {
    for (const f of CONDITION_FIELDS) {
      expect(f.defaultValue).toBeGreaterThanOrEqual(f.min)
      expect(f.defaultValue).toBeLessThanOrEqual(f.max)
      expect((f.defaultValue - f.min) % f.step).toBeCloseTo(0, 8)
      expect(f.label.length).toBeGreaterThan(1)
      expect(f.hint.length).toBeGreaterThan(5)
      expect(f.metric.length).toBeGreaterThan(2)
      expect(f.suffix.length).toBeGreaterThan(0)
    }
  })

  it('按 key 取字段，未知 key 返回 undefined', () => {
    expect(getConditionField('roe_min')?.label).toBe('ROE 均值')
    expect(getConditionField('nope_min')).toBeUndefined()
  })

  it('formatConditionValue：百分比直接跟 %，金额带空格单位', () => {
    const gm = getConditionField('gross_margin_min')!
    const ocf = getConditionField('ocf_per_share_min')!
    expect(formatConditionValue(gm, 30)).toBe('30%')
    expect(formatConditionValue(ocf, 0.5)).toBe('0.5 元')
  })

  it('search 按中文名/说明/英文 key 匹配，大小写不敏感', () => {
    expect(filterConditionFields('股息').map((f) => f.key)).toEqual(['dividend_yield_min'])
    expect(filterConditionFields('roe').map((f) => f.key)).toEqual(['roe_min'])
    expect(filterConditionFields('现金流').some((f) => f.key === 'ocf_per_share_min')).toBe(true)
    expect(filterConditionFields('')).toHaveLength(CONDITION_FIELDS.length)
    expect(filterConditionFields('不存在的词')).toEqual([])
  })

  it('分组按注册表顺序聚合，组内不丢字段', () => {
    const groups = groupConditionFields(CONDITION_FIELDS)
    expect(groups.reduce((n, g) => n + g.fields.length, 0)).toBe(CONDITION_FIELDS.length)
    expect(groups.map((g) => g.group)).toContain('盈利能力')
  })
})

describe('预设套餐', () => {
  it('提供 4 个套餐，id/name 唯一', () => {
    expect(SCREENER_PRESETS.map((p) => p.id)).toEqual(['quality', 'growth', 'dividend', 'cashcow'])
    expect(new Set(SCREENER_PRESETS.map((p) => p.name)).size).toBe(4)
  })

  it('每个套餐引用的 key 都在注册表里，值在字段范围内，且有说明文案', () => {
    for (const p of SCREENER_PRESETS) {
      expect(Object.keys(p.conditions).length).toBeGreaterThanOrEqual(2)
      expect(p.tagline.length).toBeGreaterThan(3)
      for (const [key, value] of Object.entries(p.conditions)) {
        const field = getConditionField(key)
        expect(field, `${p.name} 引用了未知字段 ${key}`).toBeTruthy()
        expect(value).toBeGreaterThanOrEqual(field!.min)
        expect(value).toBeLessThanOrEqual(field!.max)
      }
    }
  })

  it('applyPreset 返回副本，改动不会污染套餐定义', () => {
    const preset = SCREENER_PRESETS[0]
    const applied = applyPreset(preset)
    expect(applied).toEqual(preset.conditions)
    applied.roe_min = 999
    expect(preset.conditions.roe_min).not.toBe(999)
  })

  it('isPresetActive 只有键值完全相等才为真', () => {
    const preset = SCREENER_PRESETS[0]
    expect(isPresetActive(preset, applyPreset(preset))).toBe(true)
    expect(isPresetActive(preset, { ...preset.conditions, roe_min: 99 })).toBe(false)
    expect(isPresetActive(preset, { roe_min: 15 })).toBe(false)
    expect(isPresetActive(preset, {})).toBe(false)
  })

  it('conditionSummary 输出人类可读的条件摘要', () => {
    const preset = SCREENER_PRESETS[0]
    const summary = conditionSummary(preset.conditions)
    expect(summary).toContain('毛利率均值 ≥ 30%')
    expect(summary).toContain('ROE 均值 ≥ 15%')
    expect(summary).toContain(' · ')
  })
})

describe('条件增删与已选列表', () => {
  it('addCondition 加入默认值且不重复', () => {
    let selected = addCondition({}, 'roe_min')
    expect(selected).toEqual({ roe_min: 15 })
    const again = addCondition(selected, 'roe_min')
    expect(again).toEqual(selected)
    again.roe_min = 99
    expect(selected.roe_min).toBe(15)
  })

  it('addCondition 忽略未知 key，且不修改原对象', () => {
    const base = { gross_margin_min: 30 }
    expect(addCondition(base, 'unknown_min')).toEqual(base)
    expect(base).toEqual({ gross_margin_min: 30 })
  })

  it('removeCondition 删除指定条件，其余保留', () => {
    const selected = { gross_margin_min: 30, roe_min: 15 }
    expect(removeCondition(selected, 'gross_margin_min')).toEqual({ roe_min: 15 })
    expect(selected).toEqual({ gross_margin_min: 30, roe_min: 15 })
  })

  it('selectedFields 按注册表顺序返回已选字段，未知 key 被忽略', () => {
    const fields = selectedFields({ dividend_yield_min: 3, gross_margin_min: 30, bogus: 1 })
    expect(fields.map((f) => f.field.key)).toEqual(['gross_margin_min', 'dividend_yield_min'])
  })

  it('空条件集合的摘要为空字符串', () => {
    expect(conditionSummary({})).toBe('')
  })
})
