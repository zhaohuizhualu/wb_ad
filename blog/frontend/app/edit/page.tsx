'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeRaw from 'rehype-raw'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'

interface PostData {
  slug: string
  title: string
  date: string
  excerpt: string
  tags: string[]
  content: string
}

function PostEditorInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const slug = searchParams.get('slug') // null = 新建

  const [loading, setLoading] = useState(!!slug)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const [title, setTitle] = useState('')
  const [fileName, setFileName] = useState('')  // 文件名（英文数字下划线连字符），决定 URL
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [excerpt, setExcerpt] = useState('')
  const [tags, setTags] = useState('')
  const [content, setContent] = useState('# 新文章\n\n开始写作...')
  const [preview, setPreview] = useState(false)

  const fileRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // 加载已有文章
  useEffect(() => {
    if (!slug) return
    fetch(`/blog/api/posts/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject('文章不存在')))
      .then((p: PostData) => {
        setTitle(p.title)
        setFileName(p.slug || '')
        setDate(p.date || new Date().toISOString().slice(0, 10))
        setExcerpt(p.excerpt || '')
        setTags((p.tags || []).join(', '))
        setContent(p.content)
      })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false))
  }, [slug])

  // 在光标处插入文本
  const insertAtCursor = useCallback((text: string) => {
    const ta = textareaRef.current
    if (!ta) return
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const next = content.slice(0, start) + text + content.slice(end)
    setContent(next)
    requestAnimationFrame(() => {
      ta.focus()
      ta.selectionStart = ta.selectionEnd = start + text.length
    })
  }, [content])

  // 包裹选中文字（加粗/斜体等）
  const wrapSelection = useCallback((before: string, after = before) => {
    const ta = textareaRef.current
    if (!ta) return
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const selected = content.slice(start, end) || '文字'
    const next = content.slice(0, start) + before + selected + after + content.slice(end)
    setContent(next)
    requestAnimationFrame(() => {
      ta.focus()
      ta.selectionStart = start + before.length
      ta.selectionEnd = start + before.length + selected.length
    })
  }, [content])

  // 图片上传
  const handleUploadImage = useCallback(async (file: File) => {
    setMsg('图片上传中...')
    const fd = new FormData()
    fd.append('file', file)
    try {
      const res = await fetch('/blog/api/upload-image', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || '上传失败')
      insertAtCursor(`\n![${file.name.replace(/\.[^.]*$/, '')}](${data.url})\n`)
      setMsg(`图片已上传：${data.url}`)
    } catch (e) {
      setError('图片上传失败: ' + String(e))
    }
  }, [insertAtCursor])

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) handleUploadImage(file)
    e.target.value = ''
  }

  // 粘贴图片（截图直接 Ctrl+V）
  const onPaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items
    if (!items) return
    const arr = Array.from(items as unknown as ArrayLike<DataTransferItem>)
    for (const item of arr) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          e.preventDefault()
          handleUploadImage(file)
        }
        return
      }
    }
  }

  const handleSave = async () => {
    setSaving(true)
    setError('')
    setMsg('')
    try {
      const name = fileName.trim()
      if (!name) {
        throw new Error('请填写文件名称（英文/数字/下划线/连字符）')
      }
      if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
        throw new Error('文件名称只能包含英文、数字、下划线和连字符')
      }
      const payload: Record<string, unknown> = {
        title: title.trim(),
        date,
        excerpt: excerpt.trim(),
        tags: tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
        content,
      }
      const res = slug
        ? await fetch(`/blog/api/posts/${encodeURIComponent(slug)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, newSlug: name }),
          })
        : await fetch('/blog/api/posts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, slug: name }),
          })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || '保存失败')

      setMsg('保存成功')
      // 新建后跳到编辑态（URL 带 slug）
      if (!slug && data.slug) {
        router.replace(`/blog/edit?slug=${encodeURIComponent(data.slug)}`)
      } else if (slug && data.slug && data.slug !== slug) {
        router.replace(`/blog/edit?slug=${encodeURIComponent(data.slug)}`)
      }
    } catch (e) {
      setError('保存失败: ' + String(e))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!slug) return
    if (!confirm(`确定删除《${title}》？此操作不可恢复。`)) return
    try {
      const res = await fetch(`/blog/api/posts/${encodeURIComponent(slug)}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('删除失败')
      router.push('/blog')
    } catch (e) {
      setError('删除失败: ' + String(e))
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen">
        <div className="mx-auto max-w-5xl px-6 py-20 text-center text-gray-400">加载中...</div>
      </main>
    )
  }

  const toolBtn = 'rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-700 hover:bg-gray-100'

  return (
    <main className="min-h-screen">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link href="/blog" className="text-sm text-blue-600 hover:underline">← 返回列表</Link>
              {/* 跨应用链接：首页在网关的 / 下（财务 dashboard），绕过 basePath */}
              <a href="/" target="_top" className="text-sm text-blue-600 hover:underline">🏠 返回首页</a>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={() => setPreview(!preview)} className={toolBtn}>
                {preview ? '编辑' : '预览'}
              </button>
              {slug && (
                <>
                  <Link href={`/blog/post/${slug}`} className={toolBtn}>查看</Link>
                  <button onClick={handleDelete} className="rounded border border-red-300 bg-white px-2 py-1 text-sm text-red-600 hover:bg-red-50">删除</button>
                </>
              )}
              <button
                onClick={handleSave}
                disabled={saving}
                className="rounded bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? '保存中...' : '保存'}
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-6">
        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}
        {msg && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{msg}</div>
        )}

        {/* 元信息 */}
        <div className="mb-4 grid grid-cols-1 gap-4 rounded-lg border border-gray-200 bg-white p-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">标题</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">
              文件名称 <span className="font-normal text-gray-400">.md（决定 URL，仅英文/数字/_/-）</span>
            </label>
            <div className="flex items-center">
              <input value={fileName} onChange={(e) => setFileName(e.target.value.replace(/\s+/g, '_'))}
                placeholder="weibo_summary"
                className={`w-full rounded border px-3 py-2 text-sm focus:outline-none font-mono ${
                  fileName && !/^[a-zA-Z0-9_-]+$/.test(fileName)
                    ? 'border-red-400 focus:border-red-500'
                    : 'border-gray-300 focus:border-blue-500'
                }`} />
            </div>
            {fileName && (
              <p className={`mt-1 text-xs ${/^[a-zA-Z0-9_-]+$/.test(fileName) ? 'text-gray-400' : 'text-red-500'}`}>
                URL: /blog/post/{fileName}
              </p>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">日期</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">标签（逗号分隔）</label>
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="推荐系统, 计算广告"
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-gray-500">摘要（列表页展示）</label>
            <input value={excerpt} onChange={(e) => setExcerpt(e.target.value)}
              className="w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
          </div>
        </div>

        {/* 工具栏 */}
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2">
          <button onClick={() => wrapSelection('**')} className={toolBtn} title="加粗">B</button>
          <button onClick={() => wrapSelection('*')} className={toolBtn} title="斜体">I</button>
          <button onClick={() => insertAtCursor('\n## ')} className={toolBtn} title="二级标题">H2</button>
          <button onClick={() => insertAtCursor('\n- ')} className={toolBtn} title="列表">• 列表</button>
          <button onClick={() => insertAtCursor('\n```\n\n```\n')} className={toolBtn} title="代码块">{'{ }'}</button>
          <button onClick={() => insertAtCursor('\n> ')} className={toolBtn} title="引用">❝</button>
          <button onClick={() => insertAtCursor('\n| 列1 | 列2 |\n| --- | --- |\n|  |  |\n')} className={toolBtn} title="表格">表格</button>
          <span className="mx-1 text-gray-300">|</span>
          <button onClick={() => fileRef.current?.click()} className={toolBtn} title="上传图片">🖼 图片</button>
          <input ref={fileRef} type="file" accept="image/*" onChange={onFileChange} className="hidden" />
          <span className="text-xs text-gray-400">支持粘贴截图（Ctrl+V）</span>
        </div>

        {/* 编辑区 / 预览区 */}
        {preview ? (
          <div className="min-h-[60vh] rounded-lg border border-gray-200 bg-white p-8">
            <div className="prose-blog">
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeRaw, rehypeHighlight, rehypeKatex]}>
                {content}
              </ReactMarkdown>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <textarea
              ref={textareaRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onPaste={onPaste}
              spellCheck={false}
              className="min-h-[60vh] resize-y rounded-lg border border-gray-200 bg-white p-4 font-mono text-sm leading-relaxed focus:border-blue-500 focus:outline-none"
            />
            <div className="min-h-[60vh] overflow-auto rounded-lg border border-gray-200 bg-white p-8">
              <div className="prose-blog">
                <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeRaw, rehypeHighlight, rehypeKatex]}>
                  {content}
                </ReactMarkdown>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}

import { Suspense } from 'react'

export default function PostEditor() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-6 py-20 text-center text-gray-400">加载中...</div>}>
      <PostEditorInner />
    </Suspense>
  )
}
