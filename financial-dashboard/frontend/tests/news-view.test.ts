import { describe, it, expect } from 'vitest'
import { filterNewsItems, kindBadge, formatRelativeTime, SOURCE_KINDS } from '../lib/news-view'
import { joinNewsItems } from '../lib/api/news'
import type { NewsItem, NewsSource } from '../lib/api'

const item = (over: Partial<NewsItem> = {}) =>
  ({
    id: 1, source_id: 1, title: '某消息', url: 'https://a.com/1',
    summary: '摘要', published_at: '2026-12-26 09:00:00', source_name: '某人物',
    source_kind: '人物', ...over,
  } as NewsItem)

describe('news-view 纯函数', () => {
  it('SOURCE_KINDS 覆盖四种类型', () => {
    expect(SOURCE_KINDS).toEqual(['人物', '播客频道', '财经媒体', '话题关键词'])
  })

  it('按类型筛选，全部返回原列表', () => {
    const items = [
      item({ id: 1, source_kind: '人物' }),
      item({ id: 2, source_kind: '播客频道' }),
      item({ id: 3, source_kind: '财经媒体' }),
    ]
    expect(filterNewsItems(items, '全部')).toHaveLength(3)
    expect(filterNewsItems(items, '播客频道').map((i) => i.id)).toEqual([2])
    expect(filterNewsItems(items, '人物').map((i) => i.id)).toEqual([1])
  })

  it('类型徽标区分播客/人物/订阅', () => {
    expect(kindBadge('播客频道')).toBe('播客')
    expect(kindBadge('人物')).toBe('人物')
    expect(kindBadge('财经媒体')).toBe('订阅')
    expect(kindBadge('话题关键词')).toBe('全网')
  })

  it('相对时间：分钟/小时/天/未知', () => {
    expect(formatRelativeTime('2026-12-26 09:30:00', new Date('2026-12-26T10:00:00Z'))).toBe('30 分钟前')
    expect(formatRelativeTime('2026-12-26 07:00:00', new Date('2026-12-26T10:00:00Z'))).toBe('3 小时前')
    expect(formatRelativeTime('2026-12-24 10:00:00', new Date('2026-12-26T10:00:00Z'))).toBe('2 天前')
    expect(formatRelativeTime('', new Date('2026-12-26T10:00:00Z'))).toBe('')
  })

  it('joinNewsItems 关联来源名称/类型并丢弃孤儿条目', () => {
    const sources = [
      { id: 1, name: '某经济学家', kind: '人物' },
      { id: 2, name: '某播客', kind: '播客频道' },
    ] as NewsSource[]
    const raw = [
      item({ id: 10, source_id: 1 }),
      item({ id: 11, source_id: 2 }),
      item({ id: 12, source_id: 99 }),
    ]
    const joined = joinNewsItems(raw, sources)
    expect(joined.map((i) => i.id)).toEqual([10, 11])
    expect(joined[0].source_name).toBe('某经济学家')
    expect(joined[1].source_kind).toBe('播客频道')
  })
})
