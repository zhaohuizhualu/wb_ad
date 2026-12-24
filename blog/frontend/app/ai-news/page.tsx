import Link from 'next/link'
import { getAllAiNews } from '@/lib/ai-news'

export const dynamic = 'force-dynamic'

export default function AiNewsHome() {
  const items = getAllAiNews()

  return (
    <main className="min-h-screen">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-3xl px-6 py-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold">AI 每日资讯</h1>
              <p className="mt-1 text-sm text-gray-500">X 上的 AI 动态 · 大佬观点 · 国际政策 · 公司模型</p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="rounded border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
              >
                ← 返回博客
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-6 py-8">
        {items.length === 0 ? (
          <div className="py-20 text-center text-gray-400">
            <p className="text-lg">还没有 AI 资讯</p>
            <p className="mt-2 text-sm">
              每日 07:30 自动更新，内容源为 X 公开讨论与 AI 官方博客
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {items.map((item) => (
              <article
                key={item.slug}
                className="rounded-lg border border-gray-100 bg-white p-6 shadow-sm transition hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-4">
                  <Link href={`/ai-news/${item.slug}`} className="flex-1">
                    <h2 className="text-xl font-bold hover:text-blue-600">{item.title}</h2>
                  </Link>
                  {item.date && (
                    <time className="shrink-0 text-sm text-gray-500">{item.date}</time>
                  )}
                </div>
                {item.excerpt && (
                  <p className="mt-2 text-gray-600 line-clamp-3">{item.excerpt}</p>
                )}
                {item.video && item.video_duration ? (
                  <p className="mt-1 text-xs text-gray-400">视频版 · {Math.round(item.video_duration)}s</p>
                ) : null}
                {item.tags && item.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
