import Link from 'next/link'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeRaw from 'rehype-raw'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
// KaTeX 渲染样式（npm 包内自带 css，无需拷贝字体文件）
import 'katex/dist/katex.min.css'
import { getPost } from '@/lib/posts'
import { notFound } from 'next/navigation'
import Lightbox from '@/components/Lightbox'

export const dynamic = 'force-dynamic'

export default function PostPage({ params }: { params: { slug: string } }) {
  const post = getPost(params.slug)
  if (!post) notFound()

  return (
    <main className="min-h-screen">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-3xl px-6 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link href="/" className="text-sm text-blue-600 hover:underline">
                ← 返回列表
              </Link>
              {/* 跨应用链接：首页在网关的 / 下（财务 dashboard），绕过 basePath */}
              <a href="/" target="_top" className="text-sm text-blue-600 hover:underline">
                🏠 返回首页
              </a>
            </div>
            <Link
              href={`/edit?slug=${encodeURIComponent(post.slug)}`}
              className="rounded border border-gray-300 px-3 py-1 text-sm text-gray-600 hover:bg-gray-50"
            >
              ✏️ 编辑
            </Link>
          </div>
          <h1 className="mt-3 text-2xl font-bold">{post.title}</h1>
          {post.date && (
            <time className="mt-1 block text-sm text-gray-500">{post.date}</time>
          )}
          {post.tags && post.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {post.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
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
              {post.content}
            </ReactMarkdown>
          </div>
        </article>
      </Lightbox>
    </main>
  )
}
