import type { NewsItem } from './api'

export const SOURCE_KINDS = ['人物', '播客频道', '财经媒体', '话题关键词'] as const

/** 资讯流时间范围选项；days=0 表示不限。 */
export const TIME_RANGES = [
  { label: '7 天', days: 7 },
  { label: '30 天', days: 30 },
  { label: '不限', days: 0 },
] as const

/** 类型徽标：把四种来源类型归为展示用的短标签。 */
export const kindBadge = (kind: string): string => {
  if (kind === '播客频道') return '播客'
  if (kind === '财经媒体') return '订阅'
  if (kind === '话题关键词') return '全网'
  return '人物'
}

/** 按类型筛选资讯；'全部' 或空返回原列表。 */
export const filterNewsItems = (items: NewsItem[], kind: string): NewsItem[] => {
  if (!kind || kind === '全部') return [...items]
  return items.filter((i) => i.source_kind === kind)
}

/** 按关键词筛选：匹配标题/摘要/来源名，大小写不敏感；空关键词返回原列表。 */
export const filterNewsByQuery = (items: NewsItem[], query: string): NewsItem[] => {
  const q = query.trim().toLowerCase()
  if (!q) return [...items]
  return items.filter((i) =>
    [i.title, i.summary || '', i.source_name || ''].some((text) => text.toLowerCase().includes(q))
  )
}

/** 按发布时间筛选最近 N 天；days<=0 返回全部，无法解析日期的条目仅在全部时保留。 */
export const filterNewsByDays = (items: NewsItem[], days: number, now: Date = new Date()): NewsItem[] => {
  if (!days || days <= 0) return [...items]
  const cutoff = now.getTime() - days * 86400000
  return items.filter((i) => {
    if (!i.published_at) return false
    const ts = Date.parse(i.published_at.replace(' ', 'T') + 'Z')
    return !Number.isNaN(ts) && ts >= cutoff
  })
}

/** 组合筛选：类型 + 关键词 + 时间范围。 */
export const filterNewsFeed = (
  items: NewsItem[],
  opts: { kind?: string; query?: string; days?: number; now?: Date }
): NewsItem[] => {
  const byKind = filterNewsItems(items, opts.kind || '全部')
  const byQuery = filterNewsByQuery(byKind, opts.query || '')
  return filterNewsByDays(byQuery, opts.days || 0, opts.now)
}

/** 相对时间：后端时间为 UTC 的 'YYYY-MM-DD HH:MM:SS'，按本地时区展示。 */
export const formatRelativeTime = (publishedAt: string, now: Date = new Date()): string => {
  if (!publishedAt) return ''
  const normalized = publishedAt.replace(' ', 'T') + 'Z'
  const ts = Date.parse(normalized)
  if (Number.isNaN(ts)) return ''
  const diffMin = Math.floor((now.getTime() - ts) / 60000)
  if (diffMin < 1) return '刚刚'
  if (diffMin < 60) return `${diffMin} 分钟前`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour} 小时前`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 30) return `${diffDay} 天前`
  return publishedAt.slice(0, 10)
}
