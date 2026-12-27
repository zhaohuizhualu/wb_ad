'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import MetricTrendChart from '@/components/analysis/MetricTrendChart'
import {
  getAnalysisCatalog, getAnalysisMetric, refreshAnalysisMetrics,
  type AnalysisCatalogResponse, type AnalysisMetricDefinition, type MetricDetailResponse,
} from '@/lib/api'
import { filterCatalogMetrics, formatMetricValue, rankSeries, statusLabel } from '@/lib/analysis-view'
import { DISCLAIMER } from '@/lib/capital-home'

const currencyForMarket = (market: string): string =>
  market === '港股' ? 'HKD' : market === '美股' ? 'USD' : 'CNY'

/** 全站财务分析：把候选指标开放给所有用户检索、对比与查看历年趋势。 */
export default function AnalysisPage() {
  const [catalog, setCatalog] = useState<AnalysisCatalogResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState<AnalysisMetricDefinition | null>(null)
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
              检索任意财务指标，查看公式口径、覆盖公司、跨公司对比与历年趋势
            </p>
            {catalog && (
              <p className="mt-1 text-xs text-gray-500">
                共 {catalog.summary.total} 项候选指标（可查看 {catalog.summary.ready} · 待接入 {catalog.summary.planned}）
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
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索财务指标：ROE、毛利率、资产负债率、股息率、PE…"
                aria-label="搜索财务指标"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCategory('')}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${category === '' ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'}`}
                >
                  全部分类
                </button>
                {catalog.summary.categories.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCategory(category === item ? '' : item)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${category === item ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-700 hover:bg-blue-100'}`}
                  >
                    {item}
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
                    <p className="mt-1 text-sm text-gray-600">{selected.description}</p>
                    <p className="mt-1 text-xs text-gray-500">计算口径：{selected.formula}</p>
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
              </section>
            )}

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
                  <p className="mt-2 line-clamp-2 text-xs text-gray-500">{item.formula}</p>
                  <p className="mt-2 text-[11px] text-gray-400">
                    {item.category} · {item.unit}
                    {item.coverage.companies > 0
                      ? ` · 覆盖 ${item.coverage.companies} 家公司（${item.coverage.latest_year}）`
                      : ' · 暂无数据'}
                  </p>
                </button>
              ))}
            </section>
            {visible.length === 0 && (
              <p className="rounded-2xl border border-blue-100 bg-white/90 p-10 text-center text-sm text-gray-500">
                未找到匹配的指标，试试其他关键词或切换分类。
              </p>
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
