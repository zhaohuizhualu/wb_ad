'use client'

import { useState } from 'react'
import { ScreenerResult, screenStocks } from '@/lib/api'
import ScreenerResults from '@/components/screener/ScreenerResults'
import { SCREENER_MARKETS, CURRENT_YEAR, DEFAULT_FILTERS } from '@/lib/screener-options'
import {
  SCREENER_PRESETS,
  applyPreset,
  addCondition,
  removeCondition,
  isPresetActive,
  selectedFields,
  filterConditionFields,
  groupConditionFields,
  formatConditionValue,
  conditionSummary,
  type ConditionSelection,
  type ScreenerConditionField,
  type ScreenerPreset,
} from '@/lib/screener-conditions'

export default function ScreenerPage() {
  const [market, setMarket] = useState<string>(DEFAULT_FILTERS.market)
  const [startYear, setStartYear] = useState(DEFAULT_FILTERS.startYear)
  const [endYear, setEndYear] = useState<string>(DEFAULT_FILTERS.endYear)

  // 已选条件：不预置任何条件，由用户从空白窗口添加或点击套餐一键填入
  const [selected, setSelected] = useState<ConditionSelection>({})
  const [addingOpen, setAddingOpen] = useState(false)
  const [conditionQuery, setConditionQuery] = useState('')

  const [results, setResults] = useState<ScreenerResult[]>([])
  const [resultFields, setResultFields] = useState<ScreenerConditionField[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)
  const [resultMsg, setResultMsg] = useState('')

  const fields = selectedFields(selected)

  const runSearch = async (selection: ConditionSelection) => {
    setLoading(true)
    setError('')
    setSearched(true)

    try {
      const params: Parameters<typeof screenStocks>[0] = {
        market,
        start_year: startYear,
        ...selection,
      }
      if (endYear) {
        params.end_year = parseInt(endYear)
      }

      const data = await screenStocks(params)
      setResults(data.results)
      setResultMsg(data.message)
      setResultFields(selectedFields(selection).map((item) => item.field))
    } catch (err: any) {
      console.error('筛选失败:', err)
      setError('筛选失败: ' + (err?.message || String(err)))
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  const handleSearch = () => {
    void runSearch(selected)
  }

  const handlePreset = (preset: ScreenerPreset) => {
    const next = applyPreset(preset)
    setSelected(next)
    setAddingOpen(false)
    setConditionQuery('')
    void runSearch(next)
  }

  const handleAdd = (key: string) => {
    setSelected((prev) => addCondition(prev, key))
    setAddingOpen(false)
    setConditionQuery('')
  }

  const handleRemove = (key: string) => {
    setSelected((prev) => removeCondition(prev, key))
  }

  const handleValueChange = (key: string, value: number) => {
    setSelected((prev) => ({ ...prev, [key]: value }))
  }

  const handleReset = () => {
    setMarket(DEFAULT_FILTERS.market)
    setStartYear(DEFAULT_FILTERS.startYear)
    setEndYear(DEFAULT_FILTERS.endYear)
    setSelected({})
    setAddingOpen(false)
    setConditionQuery('')
    setResults([])
    setResultFields([])
    setSearched(false)
    setError('')
    setResultMsg('')
  }

  const matchedFields = filterConditionFields(conditionQuery)

  return (
    <main className="site-page min-h-screen">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">筛选股票</h1>
          <p className="mt-2 text-sm text-gray-600">
            用预设套餐一键筛选，或在空白窗口按需添加条件自行组合。统计期间各指标按历年均值（股息率为最新值）与阈值比较。
          </p>
          <p className="mt-1 text-xs text-blue-600">
            A股为全市场实时拉取（覆盖5000+只股票），筛选可能需要10-30秒；港股/美股从已收录公司中筛选。
          </p>
        </header>

        {/* 顶部：一键预设套餐 */}
        <section className="mb-5 rounded-2xl border border-blue-100 bg-white/95 p-5 shadow-sm">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-bold text-gray-900">一键预设套餐</h2>
            <span className="text-xs text-gray-500">点一下自动填好条件并开始筛选，之后仍可手动增删调整</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SCREENER_PRESETS.map((preset) => {
              const active = isPresetActive(preset, selected)
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`preset-${preset.id}`}
                  aria-pressed={active}
                  onClick={() => handlePreset(preset)}
                  className={
                    'rounded-xl border px-4 py-3 text-left transition ' +
                    (active
                      ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
                      : 'border-gray-200 bg-white hover:border-blue-300 hover:bg-blue-50/40')
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-gray-900">{preset.name}</span>
                    {active && (
                      <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-medium text-white">
                        已套用
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-gray-500">{preset.tagline}</p>
                  <p className="mt-2 text-[11px] leading-5 text-blue-700">
                    {conditionSummary(preset.conditions)}
                  </p>
                </button>
              )
            })}
          </div>
        </section>

        {/* 基础设置 */}
        <section className="rounded-2xl border border-gray-100 bg-white/95 p-5 shadow-sm">
          <h2 className="mb-4 text-base font-bold text-gray-900">筛选范围</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="screener-market" className="mb-2 block text-sm font-medium text-gray-700">
                市场 <span className="text-red-500">*</span>
              </label>
              <select
                id="screener-market"
                value={market}
                onChange={(e) => setMarket(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {SCREENER_MARKETS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="screener-start-year" className="mb-2 block text-sm font-medium text-gray-700">
                起始年份 <span className="text-red-500">*</span>
              </label>
              <input
                id="screener-start-year"
                type="number"
                value={startYear}
                onChange={(e) => setStartYear(parseInt(e.target.value) || 2015)}
                min={2000}
                max={CURRENT_YEAR}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="screener-end-year" className="mb-2 block text-sm font-medium text-gray-700">
                终止年份 <span className="text-xs text-gray-400">(空=截止当前)</span>
              </label>
              <input
                id="screener-end-year"
                type="number"
                value={endYear}
                onChange={(e) => setEndYear(e.target.value)}
                placeholder={String(CURRENT_YEAR)}
                min={2000}
                max={CURRENT_YEAR}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* 空白条件窗口：已选条件 + 添加条件 */}
          <div className="mt-6 border-t border-gray-100 pt-5" data-testid="condition-builder">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">筛选条件</h2>
              <span className="text-xs text-gray-400">已选 {fields.length} 项</span>
            </div>

            {fields.length === 0 ? (
              <div
                data-testid="condition-empty"
                className="rounded-xl border border-dashed border-gray-300 bg-gray-50/60 px-4 py-8 text-center"
              >
                <p className="text-sm text-gray-500">还没有添加筛选条件</p>
                <p className="mt-1 text-xs text-gray-400">
                  点击下方「添加筛选条件」自行组合，或直接点上面的预设套餐
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {fields.map(({ field, value }) => (
                  <li
                    key={field.key}
                    data-testid={`selected-${field.key}`}
                    className="rounded-xl border border-gray-100 bg-white p-3 sm:p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-sm font-medium text-gray-800">{field.label}</span>
                        <span className="text-sm font-semibold text-blue-600">
                          ≥ {formatConditionValue(field, value)}
                        </span>
                        <span className="text-xs text-gray-400">{field.hint}</span>
                      </div>
                      <button
                        type="button"
                        aria-label={`删除 ${field.label}`}
                        onClick={() => handleRemove(field.key)}
                        className="rounded-md px-2 py-1 text-xs text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                      >
                        删除
                      </button>
                    </div>
                    <input
                      type="range"
                      aria-label={`${field.label}阈值`}
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={value}
                      onChange={(e) => handleValueChange(field.key, Number(e.target.value))}
                      className="mt-2 w-full accent-blue-600"
                    />
                    <div className="mt-1 flex justify-between text-[11px] text-gray-400">
                      <span>{formatConditionValue(field, field.min)}</span>
                      <span>{formatConditionValue(field, field.max)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4">
              {!addingOpen ? (
                <button
                  type="button"
                  data-testid="add-condition"
                  onClick={() => {
                    setAddingOpen(true)
                    setConditionQuery('')
                  }}
                  className="w-full rounded-xl border border-dashed border-blue-300 px-4 py-3 text-sm font-medium text-blue-600 transition hover:bg-blue-50"
                >
                  ＋ 添加筛选条件
                </button>
              ) : (
                <div
                  data-testid="condition-picker"
                  className="rounded-xl border border-blue-200 bg-blue-50/40 p-3"
                >
                  <div className="flex items-center gap-2">
                    <input
                      autoFocus
                      aria-label="搜索筛选条件"
                      value={conditionQuery}
                      onChange={(e) => setConditionQuery(e.target.value)}
                      placeholder="搜索条件，如 ROE、股息、现金流"
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setAddingOpen(false)
                        setConditionQuery('')
                      }}
                      className="shrink-0 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-500 hover:bg-gray-50"
                    >
                      取消
                    </button>
                  </div>

                  {matchedFields.length === 0 ? (
                    <p className="mt-4 text-center text-xs text-gray-400">没有匹配的条件</p>
                  ) : (
                    groupConditionFields(matchedFields).map((group) => (
                      <div key={group.group} className="mt-3">
                        <p className="mb-1 px-1 text-xs font-semibold text-gray-400">
                          {group.group}
                        </p>
                        <ul className="space-y-1">
                          {group.fields.map((field) => {
                            const added = selected[field.key] !== undefined
                            return (
                              <li key={field.key}>
                                <button
                                  type="button"
                                  disabled={added}
                                  onClick={() => handleAdd(field.key)}
                                  className={
                                    'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition ' +
                                    (added
                                      ? 'cursor-not-allowed bg-transparent opacity-60'
                                      : 'bg-white hover:bg-blue-50')
                                  }
                                >
                                  <span className="min-w-0">
                                    <span className="text-sm text-gray-800">{field.label}</span>
                                    <span className="ml-2 text-xs text-gray-400">{field.hint}</span>
                                  </span>
                                  <span className="shrink-0 text-xs font-medium text-blue-600">
                                    {added ? '已添加' : '添加'}
                                  </span>
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 操作按钮 */}
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              重置
            </button>
            <button
              type="button"
              onClick={handleSearch}
              disabled={loading}
              className="rounded-lg bg-blue-600 px-6 py-2 text-sm font-medium text-white shadow hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? '筛选中...' : '开始筛选'}
            </button>
          </div>
        </section>

        {/* 错误提示 */}
        {error && (
          <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* 结果区域 */}
        {searched && !loading && !error && (
          <ScreenerResults
            results={results}
            message={resultMsg}
            columns={resultFields.length > 0 ? resultFields : undefined}
          />
        )}

        {/* 加载中 */}
        {loading && (
          <div className="mt-8 py-20 text-center text-gray-500">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600"></div>
            <p className="mt-4">正在实时拉取全市场数据并筛选，请稍候...</p>
          </div>
        )}
      </div>
    </main>
  )
}
