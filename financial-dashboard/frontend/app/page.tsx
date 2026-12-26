'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  getCompanies, getNewsSources, getNewsItems, getBlogPosts, joinNewsItems,
  Company, NewsItem, NewsSource, BlogPost,
} from '@/lib/api'
import { filterNewsItems } from '@/lib/news-view'
import CompanyLogo from '@/components/CompanyLogo'
import AddCompanyModal from '@/components/home/AddCompanyModal'
import NewsFeedList from '@/components/news/NewsFeedList'

const NEWS_KINDS = ['全部', '人物', '播客', '订阅', '全网'] as const

const KIND_TO_FILTER: Record<string, string> = {
  全部: '全部', 人物: '人物', 播客: '播客频道', 订阅: '财经媒体', 全网: '话题关键词',
}

export default function Home() {
  const [companies, setCompanies] = useState<Company[]>([])
  const [newsItems, setNewsItems] = useState<NewsItem[]>([])
  const [posts, setPosts] = useState<BlogPost[]>([])
  const [newsKind, setNewsKind] = useState<string>('全部')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [companyList, sources, items, blogPosts] = await Promise.all([
        getCompanies(),
        getNewsSources().catch(() => [] as NewsSource[]),
        getNewsItems(20).catch(() => [] as NewsItem[]),
        getBlogPosts(3).catch(() => [] as BlogPost[]),
      ])
      setCompanies(companyList)
      setNewsItems(joinNewsItems(items, sources))
      setPosts(blogPosts)
    } catch (err) {
      console.error('加载首页数据失败:', err)
      setError('数据加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const visibleNews = filterNewsItems(newsItems, KIND_TO_FILTER[newsKind] || '全部').slice(0, 6)

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-7xl px-6 py-8">
        <header className="mb-7">
          <h1 className="text-2xl font-bold text-gray-900">金融财务工作站</h1>
          <p className="mt-1 text-sm text-gray-500">公司财务数据 · 金融资讯 · 研究笔记</p>
        </header>

        {loading && <div className="py-20 text-center text-gray-500">加载中...</div>}
        {!loading && error && <div className="py-20 text-center text-red-500">{error}</div>}

        {!loading && !error && (
          <div className="flex flex-col gap-5">
            {/* 主区：① 公司财务数据 + ② 金融资讯 */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <section className="rounded-2xl border border-gray-100 bg-white shadow-sm lg:col-span-7">
                <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900">公司财务数据</h2>
                    <p className="text-xs text-gray-400">点击公司 logo 查看详情</p>
                  </div>
                  <Link href="/screener" className="text-sm text-blue-600 hover:underline">
                    筛选股票 →
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-4 p-6 sm:grid-cols-3">
                  {companies.map((company) => (
                    <Link
                      key={company.code}
                      href={`/company/${company.code}`}
                      className="group flex flex-col items-center rounded-2xl border border-gray-100 bg-white px-3 py-6 shadow-sm transition hover:-translate-y-1 hover:border-blue-100 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      aria-label={`查看${company.name}财务数据`}
                    >
                      <CompanyLogo name={company.name} logoUrl={company.logo_url} />
                      <div className="mt-4 text-center text-sm font-semibold text-gray-900 group-hover:text-blue-700">
                        {company.name}
                      </div>
                    </Link>
                  ))}
                  <button
                    onClick={() => setShowAddForm(true)}
                    className="group flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 bg-white px-3 py-6 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:bg-blue-50 hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-2xl text-blue-600 transition group-hover:bg-blue-200">
                      +
                    </div>
                    <div className="mt-4 text-center text-sm font-semibold text-gray-500 group-hover:text-blue-700">
                      添加新公司
                    </div>
                  </button>
                </div>
              </section>

              <section className="rounded-2xl border border-gray-100 bg-white shadow-sm lg:col-span-5">
                <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900">金融资讯</h2>
                    <p className="text-xs text-gray-400">监控来源最新动态</p>
                  </div>
                  <Link href="/news" className="text-sm text-blue-600 hover:underline">
                    管理来源 →
                  </Link>
                </div>
                <div className="flex flex-wrap gap-2 border-b border-gray-100 px-5 py-2.5">
                  {NEWS_KINDS.map((kind) => (
                    <button
                      key={kind}
                      onClick={() => setNewsKind(kind)}
                      className={`rounded-full border px-3 py-0.5 text-xs font-medium ${
                        newsKind === kind
                          ? 'border-blue-200 bg-blue-50 text-blue-700'
                          : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                      }`}
                    >
                      {kind}
                    </button>
                  ))}
                </div>
                <NewsFeedList items={visibleNews} />
              </section>
            </div>

            {/* ③ 我的博客 */}
            <section className="rounded-2xl border border-gray-100 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">我的博客</h2>
                  <p className="text-xs text-gray-400">研究笔记 · Daily · 简历</p>
                </div>
                <Link href="/blog" className="text-sm text-blue-600 hover:underline">
                  进入博客 →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-3">
                {posts.length === 0 ? (
                  <p className="text-sm text-gray-400">暂无博客文章</p>
                ) : (
                  posts.map((post) => (
                    <Link
                      key={post.slug}
                      href={post.url}
                      className="rounded-xl border border-gray-100 p-4 transition hover:border-blue-100 hover:shadow-sm"
                    >
                      <div className="text-xs text-gray-400">{post.date}</div>
                      <div className="mt-1 text-sm font-semibold text-gray-900 hover:text-blue-700">
                        {post.title}
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </section>
          </div>
        )}
      </div>

      {showAddForm && (
        <AddCompanyModal
          onClose={() => setShowAddForm(false)}
          onAdded={() => { setShowAddForm(false); loadData() }}
        />
      )}
    </main>
  )
}
