import type { NewsItem } from './api'

export const SOURCE_KINDS = ['人物', '播客频道', '财经媒体', '话题关键词'] as const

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
