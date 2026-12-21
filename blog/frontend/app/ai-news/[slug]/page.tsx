import Link from 'next/link'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeRaw from 'rehype-raw'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { getAiNews } from '@/lib/ai-news'
import { notFound } from 'next/navigation'
import Lightbox from '@/components/Lightbox'

export const dynamic = 'force-dynamic'

export default function AiNewsPage({ params }: { params: { slug: string } }) {
  const item = getAiNews(params.slug)
  if (!item) notFound()

  return (
    <main className="min-h-screen">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-3xl px-6 py-6">
          <div className="flex items-center gap-4">
            <Link href="/ai-news" className="text-sm text-blue-600 hover:underline">
              ← 返回 AI 每日资讯
            </Link>
            <Link href="/" className="text-sm text-blue-600 hover:underline">
              我的博客
            </Link>
          </div>
          <h1 className="mt-3 text-2xl font-bold">{item.title}</h1>
          {item.date && <time className="mt-1 block text-sm text-gray-500">{item.date}</time>}
          {item.tags && item.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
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
        </div>
      </header>

      <Lightbox>
        <article className="mx-auto max-w-3xl px-6 py-8">
          <div className="prose-blog">
            <ReactMarkdown
              remarkPlugins={[remarkGfm, remarkMath]}
              rehypePlugins={[rehypeRaw, rehypeHighlight, rehypeKatex]}
            >
              {item.content}
            </ReactMarkdown>
          </div>
        </article>
      </Lightbox>
    </main>
  )
}
