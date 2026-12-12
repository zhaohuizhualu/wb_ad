import { describe, it, expect } from 'vitest'
import {
  isAllSelected,
  selectAll,
  toggleSeries,
  SERIES_ITEMS,
  SERIES_KEYS,
} from '@/lib/chart-series'

const ALL = ['revenue', 'gross_profit', 'net_profit']

describe('SERIES_ITEMS 共享定义', () => {
  it('三项指标 key 唯一且与 SERIES_KEYS 一致', () => {
    expect(SERIES_ITEMS).toHaveLength(3)
    expect(new Set(SERIES_KEYS).size).toBe(3)
    expect(SERIES_ITEMS.map((item) => item.key)).toEqual(SERIES_KEYS)
  })

  it('每项都有名称与合法颜色，供图例色块与折线/柱共用', () => {
    for (const item of SERIES_ITEMS) {
      expect(item.name).toBeTruthy()
      expect(item.color).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })
})

describe('isAllSelected', () => {
  it('三项全选返回 true', () => {
    expect(isAllSelected(ALL, ALL)).toBe(true)
  })

  it('部分选择返回 false', () => {
    expect(isAllSelected(['revenue'], ALL)).toBe(false)
  })

  it('空选择返回 false', () => {
    expect(isAllSelected([], ALL)).toBe(false)
  })

  it('顺序不同但集合相同仍算全选', () => {
    expect(isAllSelected(['net_profit', 'revenue', 'gross_profit'], ALL)).toBe(true)
  })
})

describe('selectAll', () => {
  it('返回全部指标，且与入参不是同一引用（避免调用方误改常量）', () => {
    const result = selectAll(ALL)
    expect(result).toEqual(ALL)
    expect(result).not.toBe(ALL)
  })
})

describe('toggleSeries：点选只看单项、可多选叠加', () => {
  it('全选态下点某一项 → 变为只看该项', () => {
    expect(toggleSeries(ALL, 'revenue', ALL)).toEqual(['revenue'])
  })

  it('只看该项时点第二项 → 两项都显示（叠加）', () => {
    expect(toggleSeries(['revenue'], 'gross_profit', ALL)).toEqual([
      'revenue',
      'gross_profit',
    ])
  })

  it('两项显示时点其中一项 → 取消该项', () => {
    expect(toggleSeries(['revenue', 'gross_profit'], 'revenue', ALL)).toEqual([
      'gross_profit',
    ])
  })

  it('取消到 0 项时回到全选，避免空图', () => {
    expect(toggleSeries(['revenue'], 'revenue', ALL)).toEqual(ALL)
  })

  it('点击不在候选集中的键 → 原样返回', () => {
    expect(toggleSeries(['revenue'], 'unknown', ALL)).toEqual(['revenue'])
  })

  it('返回顺序始终按候选集顺序，与点击先后无关', () => {
    // 先点 net_profit 再点 revenue，结果顺序仍应是 revenue 在前
    expect(toggleSeries(['net_profit'], 'revenue', ALL)).toEqual([
      'revenue',
      'net_profit',
    ])
  })

  it('全选态下点最后一项也能正确收敛到单项', () => {
    expect(toggleSeries(ALL, 'net_profit', ALL)).toEqual(['net_profit'])
  })
})
