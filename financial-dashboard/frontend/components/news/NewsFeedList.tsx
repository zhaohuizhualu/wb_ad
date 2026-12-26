import { formatRelativeTime, kindBadge } from '@/lib/news-view'
import type { NewsItem } from '@/lib/api'

const BADGE_CLASS: Record<string, string> = {
  播客: 'bg-blue-50 text-blue-700 border-blue-100',
  订阅: 'bg-green-50 text-green-700 border-green-200',
  全网: 'bg-amber-50 text-amber-700 border-amber-200',
  人物: 'bg-purple-50 text-purple-700 border-purple-200',
}

export default function NewsFeedList({ items, emptyText }: { items: NewsItem[]; emptyText?: string }) {
  if (items.length === 0) {
    return (
      <div className="px-5 py-8 text-center text-sm text-gray-400">
        {emptyText || '暂无资讯，在「管理来源」中添加人物或播客频道后会自动汇总最新动态'}
      </div>
    )
  }

  return (
    <ul className="divide-y divide-gray-100">
      {items.map((item) => {
        const badge = kindBadge(item.source_kind || '人物')
        const badgeCls = BADGE_CLASS[badge] || BADGE_CLASS['人物']
        const rel = formatRelativeTime(item.published_at || '')
        return (
          <li key={item.id} className="px-5 py-3">
            <div className="flex items-start gap-2">
              {item.url ? (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold text-gray-900 hover:text-blue-600 hover:underline"
                >
                  {item.title}
                </a>
              ) : (
                <span className="text-sm font-semibold text-gray-900">{item.title}</span>
              )}
            </div>
            {item.summary && (
              <p className="mt-1 line-clamp-2 text-xs text-gray-500">{item.summary}</p>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-gray-400">
              <span className={`rounded border px-1.5 py-0.5 text-[11px] font-medium ${badgeCls}`}>
                {badge}
              </span>
              <span>{item.source_name}</span>
              {rel && <span>· {rel}</span>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
