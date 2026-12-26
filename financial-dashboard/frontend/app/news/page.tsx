'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  getNewsSources, getNewsItems, addNewsSource, updateNewsSource,
  deleteNewsSource, refreshNews, joinNewsItems,
  NewsSource, NewsItem,
} from '@/lib/api'
import { filterNewsItems, kindBadge, SOURCE_KINDS } from '@/lib/news-view'
import NewsFeedList from '@/components/news/NewsFeedList'

const FEED_KINDS = ['全部', '人物', '播客', '订阅', '全网'] as const
const KIND_TO_FILTER: Record<string, string> = {
  全部: '全部', 人物: '人物', 播客: '播客频道', 订阅: '财经媒体', 全网: '话题关键词',
}

export default function NewsPage() {
  const [sources, setSources] = useState<NewsSource[]>([])
  const [items, setItems] = useState<NewsItem[]>([])
  const [name, setName] = useState('')
  const [kind, setKind] = useState<string>(SOURCE_KINDS[0])
  const [rssUrl, setRssUrl] = useState('')
  const [formError, setFormError] = useState('')
  const [adding, setAdding] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [message, setMessage] = useState('')
  const [feedKind, setFeedKind] = useState<string>('全部')

  const loadData = useCallback(async () => {
    const [sourceList, itemList] = await Promise.all([getNewsSources(), getNewsItems(100)])
    setSources(sourceList)
    setItems(joinNewsItems(itemList, sourceList))
  }, [])

  useEffect(() => {
    loadData().catch(() => setMessage('加载失败，请稍后重试'))
  }, [loadData])

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setFormError('请填写名称或关键词')
      return
    }
    setAdding(true)
    setFormError('')
    setMessage('')
    try {
      await addNewsSource({ name: trimmed, kind, rss_url: rssUrl.trim() || null })
      setName('')
      setRssUrl('')
      setMessage(`已添加监控：${trimmed}`)
      await loadData()
    } catch (err: any) {
      setFormError('添加失败: ' + (err?.message || String(err)))
    } finally {
      setAdding(false)
    }
  }

  const handleToggle = async (source: NewsSource) => {
    await updateNewsSource(source.id, { enabled: !source.enabled })
    await loadData()
  }

  const handleDelete = async (id: number) => {
    await deleteNewsSource(id)
    await loadData()
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    setMessage('')
    try {
      const result = await refreshNews()
      setMessage(`刷新完成，新增 ${result.inserted} 条资讯`)
      await loadData()
    } catch (err: any) {
      setMessage('刷新失败: ' + (err?.message || String(err)))
    } finally {
      setRefreshing(false)
    }
  }

  const visible = filterNewsItems(items, KIND_TO_FILTER[feedKind] || '全部')

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto flex max-w-5xl flex-col gap-5 px-6 py-8">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">金融资讯 · 来源配置</h1>
            <p className="mt-1 text-sm text-gray-500">按名字或关键词监控人物、播客频道的最新动态</p>
          </div>
          <Link href="/" className="text-sm text-blue-600 hover:underline">
            ← 返回工作台
          </Link>
        </header>

        {message && (
          <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-2 text-sm text-blue-700">
            {message}
          </div>
        )}

        <section className="rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="border-b border-gray-100 px-6 py-3 text-base font-bold text-gray-900">
            ＋ 添加监控来源
            <span className="ml-2 text-xs font-normal text-gray-400">只填名字或关键词即可，RSS 地址可选</span>
          </div>
          <form onSubmit={handleAdd} className="space-y-3 p-6">
            <div className="flex flex-wrap items-center gap-3">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="如：某财经人物、某播客频道、某个话题关键词…"
                className="min-w-[220px] flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {SOURCE_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
              <button
                type="submit"
                disabled={adding}
                className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {adding ? '添加中...' : '添加监控'}
              </button>
            </div>
            <input
              value={rssUrl}
              onChange={(e) => setRssUrl(e.target.value)}
              placeholder="高级（可留空）：播客 / 站点的 RSS 地址，粘贴后优先走精准订阅"
              className="w-full rounded-lg border border-dashed border-blue-200 bg-blue-50 px-3 py-2 text-xs text-gray-600 focus:border-blue-400 focus:outline-none"
            />
            {formError && <p className="text-xs text-red-600">{formError}</p>}
          </form>
        </section>

        <section className="rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-3">
            <span className="text-base font-bold text-gray-900">
              已配置来源 <span className="ml-1 text-xs font-normal text-gray-400">{sources.filter((s) => s.enabled).length} 个启用 · 每 2 小时自动抓取</span>
            </span>
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50"
            >
              {refreshing ? '刷新中...' : '立即刷新'}
            </button>
          </div>
          {sources.length === 0 ? (
            <p className="px-6 py-8 text-center text-sm text-gray-400">还没有监控来源，在上方添加第一个</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {sources.map((s) => (
                <li key={s.id} data-testid="news-source-row" className="flex items-center gap-3 px-6 py-3">
                  <span className="rounded border border-blue-100 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                    {kindBadge(s.kind)}
                  </span>
                  <span className="text-sm font-semibold text-gray-900">{s.name}</span>
                  <span className="text-xs text-gray-400">
                    {s.rss_url ? 'RSS + 全网' : '全网关键词'}
                  </span>
                  <div className="ml-auto flex items-center gap-3 text-xs">
                    <button
                      onClick={() => handleToggle(s)}
                      className={s.enabled ? 'text-blue-600 hover:underline' : 'text-gray-400 hover:underline'}
                    >
                      {s.enabled ? '停用' : '启用'}
                    </button>
                    <button
                      onClick={() => handleDelete(s.id)}
                      className="text-red-600 hover:underline"
                    >
                      删除
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-3">
            <span className="text-base font-bold text-gray-900">最新资讯</span>
            <div className="flex gap-2">
              {FEED_KINDS.map((k) => (
                <button
                  key={k}
                  onClick={() => setFeedKind(k)}
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                    feedKind === k
                      ? 'border-blue-200 bg-blue-50 text-blue-700'
                      : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
          <NewsFeedList items={visible} />
        </section>
      </div>
    </main>
  )
}
