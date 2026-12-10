'use client'

import { useState } from 'react'
import { ScreenerResult, screenStocks } from '@/lib/api'
import ScreenerResults from '@/components/screener/ScreenerResults'
import {
  SCREENER_MARKETS,
  GROSS_MARGIN_OPTIONS,
  NET_MARGIN_OPTIONS,
  REVENUE_YOY_OPTIONS,
  CURRENT_YEAR,
  DEFAULT_FILTERS,
} from '@/lib/screener-options'


export default function ScreenerPage() {
  const [market, setMarket] = useState<string>(DEFAULT_FILTERS.market)
  const [startYear, setStartYear] = useState(DEFAULT_FILTERS.startYear)
  const [endYear, setEndYear] = useState<string>(DEFAULT_FILTERS.endYear)
  const [grossMargin, setGrossMargin] = useState(DEFAULT_FILTERS.grossMargin)
  const [netMargin, setNetMargin] = useState(DEFAULT_FILTERS.netMargin)
  const [revenueYoy, setRevenueYoy] = useState(DEFAULT_FILTERS.revenueYoy)

  const [results, setResults] = useState<ScreenerResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)
  const [resultMsg, setResultMsg] = useState('')

  const handleSearch = async () => {
    setLoading(true)
    setError('')
    setSearched(true)

    try {
      const params: Parameters<typeof screenStocks>[0] = {
        market,
        start_year: startYear,
        gross_margin_min: grossMargin,
        net_margin_min: netMargin,
        revenue_yoy_min: revenueYoy,
      }
      if (endYear) {
        params.end_year = parseInt(endYear)
      }

      const data = await screenStocks(params)
      setResults(data.results)
      setResultMsg(data.message)
    } catch (err: any) {
      console.error('筛选失败:', err)
      setError('筛选失败: ' + (err?.message || String(err)))
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  const handleReset = () => {
    setMarket(DEFAULT_FILTERS.market)
    setStartYear(DEFAULT_FILTERS.startYear)
    setEndYear(DEFAULT_FILTERS.endYear)
    setGrossMargin(DEFAULT_FILTERS.grossMargin)
    setNetMargin(DEFAULT_FILTERS.netMargin)
    setRevenueYoy(DEFAULT_FILTERS.revenueYoy)
    setResults([])
    setSearched(false)
    setError('')
    setResultMsg('')
  }

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-6xl px-6 py-12">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">筛选股票</h1>
          <p className="mt-2 text-sm text-gray-500">
            根据财报数据筛选满足条件的股票，支持A股、港股、美股。统计期间各指标历年均值超过设定阈值。
          </p>
          <p className="mt-1 text-xs text-blue-500">
            A股为全市场实时拉取（覆盖5000+只股票），筛选可能需要10-30秒；港股/美股从已收录公司中筛选。
          </p>
        </header>

        {/* 筛选表单 */}
        <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {/* 市场 */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                市场 <span className="text-red-500">*</span>
              </label>
              <select
                value={market}
                onChange={(e) => setMarket(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {SCREENER_MARKETS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            {/* 起始年份 */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                起始年份 <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                value={startYear}
                onChange={(e) => setStartYear(parseInt(e.target.value) || 2015)}
                min={2000}
                max={CURRENT_YEAR}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* 终止年份 */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                终止年份 <span className="text-gray-400 text-xs">(空=截止当前)</span>
              </label>
              <input
                type="number"
                value={endYear}
                onChange={(e) => setEndYear(e.target.value)}
                placeholder={String(CURRENT_YEAR)}
                min={2000}
                max={CURRENT_YEAR}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            {/* 毛利率 */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                毛利率均值 &gt; <span className="text-blue-600 font-semibold">{grossMargin}%</span>
              </label>
              <input
                type="range"
                min={10}
                max={100}
                step={10}
                value={grossMargin}
                onChange={(e) => setGrossMargin(e.target.value)}
                className="w-full accent-blue-600"
                list="grossMarginMarks"
              />
              <datalist id="grossMarginMarks">
                {GROSS_MARGIN_OPTIONS.map(v => (
                  <option key={v} value={v}>{v}%</option>
                ))}
              </datalist>
              <div className="mt-1 flex justify-between text-xs text-gray-400">
                <span>10%</span>
                <span>100%</span>
              </div>
            </div>

            {/* 净利率 */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                净利率均值 &gt; <span className="text-blue-600 font-semibold">{netMargin}%</span>
              </label>
              <input
                type="range"
                min={5}
                max={50}
                step={4.5}
                value={netMargin}
                onChange={(e) => setNetMargin(e.target.value)}
                className="w-full accent-blue-600"
                list="netMarginMarks"
              />
              <datalist id="netMarginMarks">
                {NET_MARGIN_OPTIONS.map(v => (
                  <option key={v} value={v}>{v}%</option>
                ))}
              </datalist>
              <div className="mt-1 flex justify-between text-xs text-gray-400">
                <span>5%</span>
                <span>50%</span>
              </div>
            </div>

            {/* 营收同比 */}
            <div>
              <label className="mb-2 block text-sm font-medium text-gray-700">
                营收同比均值 &gt; <span className="text-blue-600 font-semibold">{revenueYoy}%</span>
              </label>
              <input
                type="range"
                min={5}
                max={50}
                step={4.5}
                value={revenueYoy}
                onChange={(e) => setRevenueYoy(e.target.value)}
                className="w-full accent-blue-600"
                list="revenueYoyMarks"
              />
              <datalist id="revenueYoyMarks">
                {REVENUE_YOY_OPTIONS.map(v => (
                  <option key={v} value={v}>{v}%</option>
                ))}
              </datalist>
              <div className="mt-1 flex justify-between text-xs text-gray-400">
                <span>5%</span>
                <span>50%</span>
              </div>
            </div>
          </div>

          {/* 操作按钮 */}
          <div className="mt-6 flex justify-end gap-3">
            <button
              onClick={handleReset}
              className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              重置
            </button>
            <button
              onClick={handleSearch}
              disabled={loading}
              className="rounded-lg bg-blue-600 px-6 py-2 text-sm font-medium text-white shadow hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? '筛选中...' : '开始筛选'}
            </button>
          </div>
        </div>

        {/* 错误提示 */}
        {error && (
          <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* 结果区域 */}
        {searched && !loading && !error && (
          <ScreenerResults results={results} message={resultMsg} />
        )}

        {/* 加载中 */}
        {loading && (
          <div className="mt-8 py-20 text-center text-gray-500">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <p className="mt-4">正在实时拉取全市场数据并筛选，请稍候...</p>
          </div>
        )}
      </div>
    </main>
  )
}
