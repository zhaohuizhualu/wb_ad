'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import MetricTrendChart from '@/components/analysis/MetricTrendChart'
import {
  getAnalysisCatalog, getAnalysisMetric, refreshAnalysisMetrics,
  type AnalysisCatalogResponse, type AnalysisMetricDefinition, type MetricDetailResponse,
} from '@/lib/api'
import { buildGuidedSections } from '@/lib/analysis-guides'
import { filterCatalogMetrics, formatMetricValue, rankSeries, statusLabel } from '@/lib/analysis-view'
import { DISCLAIMER } from '@/lib/capital-home'

const currencyForMarket = (market: string): string =>
  market === '港股' ? 'HKD' : market === '美股' ? 'USD' : 'CNY'

/** 全站财务分析：新手按分类导览认识指标，或直接检索、对比与查看历年趋势。 */
export default function AnalysisPage() {
  const [catalog, setCatalog] = useState<AnalysisCatalogResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [viewMode, setViewMode] = useState<'guide' | 'list'>('guide')
  const [selected, setSelected] = useState<AnalysisMetricDefinition | null>(null)
  const [explainOpen, setExplainOpen] = useState(false)
  const [detail, setDetail] = useState<MetricDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [companyFilter, setCompanyFilter] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState('')

  const loadCatalog = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setCatalog(await getAnalysisCatalog())
    } catch (err) {
      console.error('加载全站指标目录失败:', err)
      setError('指标目录加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCatalog()
  }, [loadCatalog])

  const openMetric = useCallback(async (metric: AnalysisMetricDefinition) => {
    setSelected(metric)
    setExplainOpen(false)
    setDetail(null)
    setCompanyFilter('')
    if (metric.status !== 'ready') return
    setDetailLoading(true)
    try {
      setDetail(await getAnalysisMetric(metric.key))
    } catch (err) {
      console.error('加载指标详情失败:', err)
      setDetail({ metric, unit: metric.unit, series: [] })
    } finally {
      setDetailLoading(false)
    }
  }, [])

  const handleRefresh = async () => {
    setRefreshing(true)
    setNotice('')
    try {
      const result = await refreshAnalysisMetrics()
      await loadCatalog()
      if (selected && selected.status === 'ready') {
        setDetail(await getAnalysisMetric(selected.key))
      }
      setNotice(
        `已刷新 ${result.companies} 家公司、${result.values} 条指标值` +
        (result.failed.length ? `（${result.failed.length} 家抓取失败）` : '')
      )
    } catch (err) {
      console.error('刷新全站指标失败:', err)
      setNotice('刷新失败，请稍后重试')
    } finally {
      setRefreshing(false)
    }
  }

  const visible = useMemo(
    () => filterCatalogMetrics(catalog?.metrics || [], query, category, status),
    [catalog, query, category, status]
  )

  const sections = useMemo(
    () => catalog ? buildGuidedSections(catalog, query, category, status) : [],
    [catalog, query, category, status]
  )

  const showGuide = viewMode === 'guide' && Boolean(catalog?.guides?.length)

  const detailSeries = useMemo(() => {
    const all = detail?.series || []
    return companyFilter ? all.filter((s) => s.code === companyFilter) : all
  }, [detail, companyFilter])

  return (
    <main className="site-page min-h-screen">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link href="/companies" className="text-sm text-blue-600 hover:underline">
              ← 返回个股分析
            </Link>
            <h1 className="mt-2 text-2xl font-bold text-gray-900">全站财务分析 · 指标库</h1>
            <p className="mt-1 text-sm text-gray-600">
              不知道从哪看起？按下面的大类依次了解，或直接搜索口语词、指标名
            </p>
            {catalog && (
              <p className="mt-1 text-xs text-gray-500">
                共 {catalog.summary.total} 项候选指标（可查看 {catalog.summary.ready} · 待接入 {catalog.summary.planned}），分 {catalog.summary.categories.length} 个大类
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="rounded-lg border border-blue-200 bg-white px-4 py-2 text-sm font-medium text-blue-700 transition hover:border-blue-400 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {refreshing ? '刷新中...' : '刷新指标数据'}
          </button>
        </header>

        {notice && (
          <div className="mb-4 rounded-xl border border-blue-100 bg-white/90 px-4 py-3 text-sm text-gray-700">
            {notice}
          </div>
        )}
        {loading && (
          <div className="rounded-2xl border border-blue-100 bg-white/90 p-10 text-center text-gray-500">
            加载中...
          </div>
        )}
        {!loading && error && (
          <div className="rounded-2xl border border-blue-100 bg-white/90 p-10 text-center text-red-500">
            {error}
          </div>
        )}

        {!loading && !error && catalog && (
          <>
            <section className="mb-6 rounded-2xl border border-blue-100 bg-white/90 p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索财务指标或提问：赚钱能力、借钱稳不稳、真金白银、ROE、股息率、PE…"
                  aria-label="搜索财务指标"
                  className="flex-1 min-w-[220px] rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
                <div className="flex rounded-lg border border-gray-200 bg-white p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode('guide')}
                    className={`rounded-md px-3 py-1.5 font-medium ${viewMode === 'guide' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:text-blue-700'}`}
                  >
                    分类导览
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`rounded-md px-3 py-1.5 font-medium ${viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:text-blue-700'}`}
                  >
                    指标清单
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCategory('')}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${category === '' ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'}`}
                >
                  全部大类
                </button>
                {(catalog.guides || []).map((guide) => (
                  <button
                    key={guide.category}
                    type="button"
                    onClick={() => setCategory(category === guide.category ? '' : guide.category)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${category === guide.category ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'}`}
                  >
                    {guide.category} · {guide.title}
                    <span className="ml-1 opacity-75">{guide.ready}/{guide.total}</span>
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  { key: '', label: '全部状态' },
                  { key: 'ready', label: '可查看' },
                  { key: 'planned', label: '待接入' },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setStatus(item.key)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${status === item.key ? 'border-blue-500 bg-blue-100 text-blue-800' : 'border-gray-200 bg-white text-gray-600 hover:border-blue-300'}`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </section>

            {selected && (
              <section className="mb-6 rounded-2xl border border-blue-100 bg-white/90 p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900 sm:text-xl">{selected.label}</h2>
                    <p className="mt-1 text-xs text-gray-400">
                      分类：{selected.category} · 单位：{selected.unit}
                      {selected.markets.length ? ` · 适用：${selected.markets.join(' / ')}` : ' · 全市场'}
                      {selected.status === 'ready' && selected.source ? ` · 数据源：${selected.source}` : ''}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${selected.status === 'ready' ? 'ready bg-green-50 text-green-700' : 'planned bg-gray-100 text-gray-600'}`}>
                    {statusLabel(selected.status)}
                  </span>
                </div>

                {selected.status === 'planned' ? (
                  <p className="mt-4 rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
                    该指标已登记为候选，暂无统一数据：{selected.reason}
                  </p>
                ) : detailLoading ? (
                  <p className="mt-4 text-sm text-gray-500">指标数据加载中...</p>
                ) : detailSeries.length === 0 ? (
                  <p className="mt-4 text-sm text-gray-500">
                    暂无可展示数据，可点击右上角「刷新指标数据」抓取。
                  </p>
                ) : (
                  <div className="mt-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-gray-800">
                        跨公司对比（覆盖 {detailSeries.length} 家）
                      </h3>
                      <select
                        aria-label="筛选公司"
                        value={companyFilter}
                        onChange={(event) => setCompanyFilter(event.target.value)}
                        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-700"
                      >
                        <option value="">全部公司</option>
                        {rankSeries(detail?.series || []).map((row) => (
                          <option key={row.code} value={row.code}>
                            {row.name}（{row.code}）
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="mb-5 overflow-x-auto">
                      <table className="w-full min-w-[420px] text-left text-sm">
                        <thead className="bg-blue-50 text-xs text-gray-600">
                          <tr>
                            <th className="px-3 py-2">公司</th>
                            <th className="px-3 py-2">市场</th>
                            <th className="px-3 py-2">年度</th>
                            <th className="px-3 py-2 text-right">最新值</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rankSeries(detailSeries).map((row) => (
                            <tr key={row.code} className="border-t border-gray-100">
                              <td className="px-3 py-2 font-medium text-gray-900">
                                <Link href={`/company/${row.code}`} className="hover:text-blue-700 hover:underline">
                                  {row.name}
                                </Link>
                                <span className="ml-1 text-xs text-gray-400">{row.code}</span>
                              </td>
                              <td className="px-3 py-2 text-gray-600">{row.market}</td>
                              <td className="px-3 py-2 text-gray-600">{row.latest_year}</td>
                              <td className="px-3 py-2 text-right font-semibold text-blue-700">
                                {formatMetricValue(row.latest, detail?.unit || selected.unit, currencyForMarket(row.market))}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <h3 className="mb-2 text-sm font-semibold text-gray-800">历年趋势</h3>
                    <MetricTrendChart series={detailSeries} unit={detail?.unit || selected.unit} />
                  </div>
                )}

                <div className="mt-5 border-t border-blue-100 pt-4">
                  <button
                    type="button"
                    aria-expanded={explainOpen}
                    aria-controls="metric-explanation-panel"
                    onClick={() => setExplainOpen((open) => !open)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg bg-blue-50/70 px-3 py-2 text-left transition hover:bg-blue-50"
                  >
                    <span className="text-sm font-semibold text-gray-800">指标解释</span>
                    <span className="text-xs font-medium text-blue-700">
                      {explainOpen ? '收起 ▲' : '展开定义与白话解读 ▼'}
                    </span>
                  </button>
                  {explainOpen && (
                    <div
                      id="metric-explanation-panel"
                      data-testid="metric-explanation"
                      className="mt-3 space-y-2 rounded-xl border border-blue-100 bg-white px-4 py-3 text-sm text-gray-700"
                    >
                      <p>
                        <span className="font-semibold text-gray-800">定义：</span>
                        {selected.description}
                      </p>
                      {selected.plain && selected.plain !== selected.description && (
                        <p className="text-blue-800">
                          <span className="font-semibold">白话解读：</span>
                          {selected.plain}
                        </p>
                      )}
                      <p>
                        <span className="font-semibold text-gray-800">计算口径：</span>
                        {selected.formula}
                      </p>
                    </div>
                  )}
                </div>
              </section>
            )}

            {showGuide ? (
              <div className="space-y-5">
                {sections.map(({ guide, groups }) => (
                  <section
                    key={guide.category}
                    data-testid={`guide-${guide.category}`}
                    className="rounded-2xl border border-blue-100 bg-white/90 p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                        {guide.order}
                      </span>
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg font-bold text-gray-900">{guide.title}</h2>
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                            {guide.category}
                          </span>
                          <span className="text-xs text-gray-500">
                            可查看 {guide.ready} / {guide.total}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-blue-700">{guide.question}</p>
                        <p className="mt-1 text-sm text-gray-600">{guide.intro}</p>
                        <p className="mt-2 rounded-lg bg-blue-50/80 px-3 py-1.5 text-xs text-gray-600">
                          <span className="font-semibold text-blue-700">阅读建议：</span>{guide.tip}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 space-y-4 border-t border-blue-100 pt-4">
                      {groups.map((group) => (
                        <div key={group.name}>
                          <div className="mb-2 flex flex-wrap items-baseline gap-2">
                            <h3 className="text-sm font-semibold text-gray-800">{group.name}</h3>
                            <span className="text-xs text-gray-500">{group.desc}</span>
                          </div>
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                            {group.metrics.map((item) => (
                              <button
                                key={item.key}
                                type="button"
                                onClick={() => openMetric(item)}
                                data-testid={`metric-card-${item.key}`}
                                className={`rounded-xl border p-3 text-left transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-sm ${
                                  selected?.key === item.key ? 'border-blue-500 bg-blue-50/80' : 'border-blue-100 bg-white'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-sm font-bold text-gray-900">{item.label}</span>
                                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${item.status === 'ready' ? 'ready bg-green-50 text-green-700' : 'planned bg-gray-100 text-gray-500'}`}>
                                    {statusLabel(item.status)}
                                  </span>
                                </div>
                                <p className="mt-1.5 text-xs text-blue-700">{item.plain}</p>
                                <p className="mt-1.5 text-[11px] text-gray-400">
                                  {item.coverage.companies > 0
                                    ? `覆盖 ${item.coverage.companies} 家公司（${item.coverage.latest_year}）`
                                    : '暂无数据'}
                                </p>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
                {sections.length === 0 && (
                  <p className="rounded-2xl border border-blue-100 bg-white/90 p-10 text-center text-sm text-gray-500">
                    未找到匹配的指标，试试更口语的说法（如「赚钱」「借钱」「分红」）或切换分类。
                  </p>
                )}
              </div>
            ) : (
              <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => openMetric(item)}
                    data-testid={`metric-card-${item.key}`}
                    className={`rounded-2xl border p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md ${
                      selected?.key === item.key ? 'border-blue-500 bg-blue-50/80' : 'border-blue-100 bg-white/90'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-gray-900">{item.label}</span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${item.status === 'ready' ? 'ready bg-green-50 text-green-700' : 'planned bg-gray-100 text-gray-500'}`}>
                        {statusLabel(item.status)}
                      </span>
                    </div>
                    {item.plain && <p className="mt-1.5 text-xs text-blue-700">{item.plain}</p>}
                    <p className="mt-2 line-clamp-2 text-xs text-gray-500">{item.formula}</p>
                    <p className="mt-2 text-[11px] text-gray-400">
                      {item.category} · {item.unit}
                      {item.coverage.companies > 0
                        ? ` · 覆盖 ${item.coverage.companies} 家公司（${item.coverage.latest_year}）`
                        : ' · 暂无数据'}
                    </p>
                  </button>
                ))}
                {visible.length === 0 && (
                  <p className="rounded-2xl border border-blue-100 bg-white/90 p-10 text-center text-sm text-gray-500">
                    未找到匹配的指标，试试其他关键词或切换分类。
                  </p>
                )}
              </section>
            )}
          </>
        )}

        <footer className="capital-footer capital-muted mt-8 border-t pt-5 text-xs leading-relaxed">
          <p>
            指标统一按各公司披露币种原币展示；A 股、港股、美股会计口径存在差异，跨公司对比请留意适用市场与计算说明。
            「待接入」为已登记的候选指标，待补齐跨市场统一数据源后开放数值。
          </p>
          <p className="mt-2">{DISCLAIMER}</p>
        </footer>
      </div>
    </main>
  )
}
