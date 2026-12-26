'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  getBuffettIndicator,
  refreshBuffettIndicator,
  type BuffettResponse,
} from '@/lib/api'
import BuffettChart from '@/components/macro/BuffettChart'
import { DISCLAIMER } from '@/lib/capital-home'

/** 宏观分析页：美国、中国、全球三个市场的市值 / GDP / 巴菲特指数图。 */
export default function MacroPage() {
  const [data, setData] = useState<BuffettResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await getBuffettIndicator())
    } catch (err) {
      console.error('加载巴菲特指数失败:', err)
      setError('数据加载失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleRefresh = async () => {
    setRefreshing(true)
    setNotice('')
    try {
      setData(await refreshBuffettIndicator())
      setNotice('已更新至最新年度数据')
    } catch (err) {
      console.error('刷新巴菲特指数失败:', err)
      setNotice('在线更新失败，已保留现有数据')
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <main className="site-page min-h-screen">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">宏观分析 · 巴菲特指数</h1>
            <p className="mt-1 text-sm text-gray-600">
              美国、中国与全球历年股市总市值、GDP 及二者比例（市值/GDP）
            </p>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="rounded-lg border border-blue-200 bg-white px-4 py-2 text-sm font-medium text-blue-700 transition hover:border-blue-400 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {refreshing ? '更新中...' : '更新数据'}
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
        {!loading && !error && data && (
          <>
            {data.markets.map((market) => (
              <BuffettChart key={market.key} market={market} />
            ))}
          </>
        )}

        <footer className="capital-footer capital-muted mt-8 border-t pt-5 text-xs leading-relaxed">
          <p>
            数据来源：世界银行开放数据（World Bank Open Data），指标为上市公司总市值（CM.MKT.LCAP.CD）与 GDP（NY.GDP.MKTP.CD），
            统一按现价美元统计；美国与全球自 1975 年起、中国自 2003 年起有完整年度记录。
            巴菲特指数 = 总市值 ÷ GDP × 100%，估值区间仅为历史参照，不构成投资建议。
            {data?.last_updated ? ` 源数据更新于 ${data.last_updated}。` : ''}
          </p>
          <p className="mt-2">{DISCLAIMER}</p>
        </footer>
      </div>
    </main>
  )
}
