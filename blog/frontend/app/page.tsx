import Link from 'next/link'
import { getAllPosts } from '@/lib/posts'

export const dynamic = 'force-dynamic'

export default function BlogHome() {
  const posts = getAllPosts()

  return (
    <main className="min-h-screen">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-3xl px-6 py-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold">我的博客</h1>
              <p className="mt-1 text-sm text-gray-500">工作记录与技术笔记</p>
            </div>
            <div className="flex items-center gap-3">
              {/* 跨应用链接：首页在网关的 / 下（财务 dashboard），绕过 basePath */}
              <a
                href="/"
                target="_top"
                className="rounded border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
              >
                🏠 返回首页
              </a>
              <Link
                href="/ai-news"
                className="rounded border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
              >
                🤖 AI 每日资讯
              </Link>
              <Link
                href="/edit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-blue-700"
              >
                ✏️ 写文章
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-6 py-8">
        {posts.length === 0 ? (
          <div className="py-20 text-center text-gray-400">
            <p className="text-lg">还没有文章</p>
            <p className="mt-2 text-sm">
              将 Markdown 文件放到 <code className="rounded bg-gray-100 px-2 py-0.5">blog/content/posts/</code> 目录即可
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {posts.map((post) => (
              <article key={post.slug} className="rounded-lg border border-gray-100 bg-white p-6 shadow-sm transition hover:shadow-md">
                <div className="flex items-start justify-between gap-4">
                  <Link href={`/post/${post.slug}`} className="flex-1">
                    <h2 className="text-xl font-bold hover:text-blue-600">{post.title}</h2>
                  </Link>
                  <Link
                    href={`/edit?slug=${encodeURIComponent(post.slug)}`}
                    className="shrink-0 rounded border border-gray-200 px-2 py-1 text-xs text-gray-500 hover:bg-gray-50"
                  >
                    编辑
                  </Link>
                </div>
                {post.date && (
                  <time className="mt-1 block text-sm text-gray-500">{post.date}</time>
                )}
                {post.excerpt && (
                  <p className="mt-2 text-gray-600 line-clamp-3">{post.excerpt}</p>
                )}
                {post.tags && post.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {post.tags.map((tag) => (
                      <span key={tag} className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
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
