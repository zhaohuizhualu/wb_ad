'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  getInvestmentNotes, addInvestmentNote, updateInvestmentNote, deleteInvestmentNote,
  type InvestmentNote,
} from '@/lib/api'

interface StockOption {
  code: string
  name: string
}

/**
 * 投资笔记：关于个股的想法 / 跟踪要点 / 复盘。
 *
 * 自包含面板（自行加载与增删改），可按关联个股筛选、按关键词搜索；
 * 列表默认按创建时间倒序（由后端保证）。
 */
export default function InvestmentNotesPanel({ stockOptions = [] }: { stockOptions?: StockOption[] }) {
  const [notes, setNotes] = useState<InvestmentNote[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [codeFilter, setCodeFilter] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [formCode, setFormCode] = useState('')
  const [saving, setSaving] = useState(false)
  const [expanded, setExpanded] = useState<Record<number, boolean>>({})

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setNotes(await getInvestmentNotes())
      setError('')
    } catch {
      setError('笔记加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // 按笔记中出现的个股生成筛选 chip
  const linkedStocks: StockOption[] = []
  const seen = new Set<string>()
  for (const n of notes) {
    if (n.code && !seen.has(n.code)) {
      seen.add(n.code)
      linkedStocks.push({ code: n.code, name: n.name || n.code })
    }
  }

  // 表单可选个股：持仓/清仓股票 + 笔记里已出现但不在列表中的代码
  const selectOptions: StockOption[] = []
  const optionSeen = new Set<string>()
  for (const o of stockOptions) {
    if (o.code && !optionSeen.has(o.code)) {
      optionSeen.add(o.code)
      selectOptions.push(o)
    }
  }
  for (const s of linkedStocks) {
    if (!optionSeen.has(s.code)) {
      optionSeen.add(s.code)
      selectOptions.push(s)
    }
  }

  const filtered = notes.filter((n) => {
    if (codeFilter && n.code !== codeFilter) return false
    const q = query.trim().toLowerCase()
    if (!q) return true
    return [n.title, n.content, n.name || '', n.code || ''].some((text) => text.toLowerCase().includes(q))
  })

  const openCreate = () => {
    setEditingId(null)
    setTitle('')
    setContent('')
    setFormCode('')
    setError('')
    setShowForm(true)
  }

  const openEdit = (note: InvestmentNote) => {
    setEditingId(note.id)
    setTitle(note.title)
    setContent(note.content)
    setFormCode(note.code || '')
    setError('')
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditingId(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedTitle = title.trim()
    const trimmedContent = content.trim()
    if (!trimmedTitle) {
      setError('请填写笔记标题')
      return
    }
    if (!trimmedContent) {
      setError('请填写笔记正文')
      return
    }
    const matched = selectOptions.find((o) => o.code === formCode)
    const payload = {
      title: trimmedTitle,
      content: trimmedContent,
      code: formCode || null,
      name: formCode ? (matched?.name || null) : null,
    }
    setSaving(true)
    setError('')
    try {
      if (editingId !== null) {
        await updateInvestmentNote(editingId, payload)
      } else {
        await addInvestmentNote(payload)
      }
      closeForm()
      await load()
    } catch (err) {
      setError('保存失败：' + ((err as Error)?.message || String(err)))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除这条笔记？')) return
    try {
      await deleteInvestmentNote(id)
      await load()
    } catch {
      setError('删除失败，请稍后重试')
    }
  }

  const chipClass = (active: boolean) =>
    `rounded-full border px-2.5 py-1 text-xs font-medium ${
      active
        ? 'border-blue-200 bg-blue-50 text-blue-700'
        : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'
    }`

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-800">投资笔记</h2>
          <p className="mt-0.5 text-xs text-gray-500">关于个股的想法、跟踪要点与复盘，按股票归档</p>
        </div>
        <button
          onClick={openCreate}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-blue-700"
        >
          ＋ 写笔记
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900">
              {editingId !== null ? '编辑笔记' : '写笔记'}
            </h3>
            <button type="button" onClick={closeForm} className="text-xs text-gray-500 hover:underline">
              取消
            </button>
          </div>
          <div>
            <label htmlFor="note-title" className="mb-1 block text-xs font-medium text-gray-700">标题</label>
            <input
              id="note-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="示例：茅台 2026 年中报跟踪"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor="note-content" className="mb-1 block text-xs font-medium text-gray-700">正文</label>
            <textarea
              id="note-content"
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="记录你的判断、关键数据、待验证的问题…"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor="note-stock" className="mb-1 block text-xs font-medium text-gray-700">关联个股</label>
            <select
              id="note-stock"
              value={formCode}
              onChange={(e) => setFormCode(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none sm:w-72"
            >
              <option value="">不关联个股</option>
              {selectOptions.map((o) => (
                <option key={o.code} value={o.code}>{`${o.name} · ${o.code}`}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50"
            >
              取消编辑
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? '保存中...' : '保存笔记'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索笔记标题、正文或股票…"
          className="min-w-[180px] flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => setCodeFilter('')} className={chipClass(codeFilter === '')}>全部</button>
          {linkedStocks.map((s) => (
            <button
              key={s.code}
              onClick={() => setCodeFilter(s.code)}
              className={chipClass(codeFilter === s.code)}
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-10 text-center text-sm text-gray-500">加载中...</div>
      ) : notes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 px-4 py-10 text-center text-sm text-gray-400">
          还没有笔记，点击「写笔记」记录关于个股的第一条想法
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 px-4 py-10 text-center text-sm text-gray-400">
          没有符合筛选条件的笔记
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => (
            <article
              key={n.id}
              data-testid={`note-card-${n.id}`}
              className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  {n.code && (
                    <a
                      href={`/company/${encodeURIComponent(n.code)}`}
                      className="mb-1 inline-flex items-center gap-1 rounded border border-blue-100 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 hover:underline"
                    >
                      <span>{n.name || n.code}</span>
                      {n.name && <span className="text-blue-400">{n.code}</span>}
                    </a>
                  )}
                  <h3 className="text-base font-semibold text-gray-900">{n.title}</h3>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-xs">
                  <button onClick={() => openEdit(n)} className="text-blue-600 hover:underline">编辑</button>
                  <button onClick={() => handleDelete(n.id)} className="text-red-600 hover:underline">删除</button>
                </div>
              </div>
              <p className={`mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-700 ${expanded[n.id] ? '' : 'line-clamp-5'}`}>
                {n.content}
              </p>
              <div className="mt-2 flex items-center gap-3 text-xs text-gray-400">
                {n.content.length > 120 && (
                  <button
                    onClick={() => setExpanded((prev) => ({ ...prev, [n.id]: !prev[n.id] }))}
                    className="text-blue-600 hover:underline"
                  >
                    {expanded[n.id] ? '收起' : '展开全文'}
                  </button>
                )}
                {n.created_at && <span>{n.created_at.slice(0, 16)}</span>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
