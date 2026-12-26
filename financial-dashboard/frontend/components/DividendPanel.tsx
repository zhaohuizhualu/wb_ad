'use client'

import { useState } from 'react'
import {
  addDividend,
  updateDividend,
  deleteDividend,
  Dividend,
  PortfolioSummary,
} from '@/lib/api'
import { MARKET_OPTIONS, formatNumber, getMarketCurrency } from '@/lib/portfolio-format'
import {
  MARKET_FILTER_ALL,
  calcDividendSectionTotals,
  filterByMarket,
  sortByCnyAmount,
} from '@/lib/portfolio-calc'
import DividendRow from '@/components/dividends/DividendRow'

/**
 * 股息收入面板。
 *
 * 数据与汇率由父页面 portfolio/page.tsx 统一拉取并传入，避免重复请求，
 * 并保证增删改后顶部「股息」总览卡片与明细实时同步。
 */
export default function DividendPanel({
  items,
  summary,
  loading,
  onChanged,
}: {
  items: Dividend[]
  summary: PortfolioSummary | null
  loading: boolean
  onChanged: () => Promise<void>
}) {
  const [showForm, setShowForm] = useState(false)
  const [marketFilter, setMarketFilter] = useState<string>(MARKET_FILTER_ALL)
  const [formMarket, setFormMarket] = useState('A股')
  const [formCode, setFormCode] = useState('')
  const [formName, setFormName] = useState('')
  const [formShares, setFormShares] = useState('')
  const [formDps, setFormDps] = useState('')
  const [formDate, setFormDate] = useState('')
  const [formNotes, setFormNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formCode || !formName) {
      setError('代码和名称必填')
      return
    }
    setSaving(true)
    setError('')
    try {
      // 表单录入的是到账金额（税后），存库口径：每股 = 到账 ÷ 数量
      const sharesNum = parseFloat(formShares) || 0
      const totalNum = parseFloat(formDps) || 0
      const dps = sharesNum > 0 && totalNum > 0 ? totalNum / sharesNum : undefined
      await addDividend({
        code: formCode,
        name: formName,
        market: formMarket,
        shares: sharesNum,
        dividend_per_share: dps,
        pay_date: formDate || undefined,
        notes: formNotes || undefined,
      })
      setShowForm(false)
      setFormCode(''); setFormName(''); setFormShares(''); setFormDps(''); setFormDate(''); setFormNotes('')
      await onChanged()
    } catch (err: any) {
      setError('添加失败: ' + (err?.message || String(err)))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除这条股息记录？')) return
    await deleteDividend(id)
    await onChanged()
  }

  const handleUpdate = async (id: number, data: Partial<Dividend>) => {
    await updateDividend(id, data)
    await onChanged()
  }

  const visible = sortByCnyAmount(filterByMarket(items, marketFilter), summary, (d) => d.total)
  const totals = calcDividendSectionTotals(items, summary, marketFilter)

  const inputCls = 'w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none'

  return (
    <div className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-800">股息收入</h2>
          <p className="text-xs text-gray-400">
            分红是价值投资的复利引擎——按市场分币种记录，合计按汇率折算人民币
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-blue-700"
        >
          {showForm ? '取消' : '记录股息'}
        </button>
      </div>

      {/* 添加表单（合计卡片已移至页面顶部「股息」总览区） */}
      {showForm && (
        <form onSubmit={handleAdd} className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">市场</label>
              <select value={formMarket} onChange={(e) => setFormMarket(e.target.value)} className={inputCls}>
                {MARKET_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">股票代码</label>
              <input type="text" value={formCode} onChange={(e) => setFormCode(e.target.value)} required
                placeholder="600519.SH" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">名称</label>
              <input type="text" value={formName} onChange={(e) => setFormName(e.target.value)} required
                placeholder="贵州茅台" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">数量（股）</label>
              <input type="number" value={formShares} onChange={(e) => setFormShares(e.target.value)} step="1" min="0"
                placeholder="300" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                到账金额（{getMarketCurrency(formMarket)}，税后）
              </label>
              <input type="number" value={formDps} onChange={(e) => setFormDps(e.target.value)} step="0.01" min="0"
                placeholder="8407.26" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">发放日期</label>
              <input type="date" value={formDate} onChange={(e) => setFormDate(e.target.value)} className={inputCls} />
            </div>
            <div className="md:col-span-6">
              <label className="mb-1 block text-sm font-medium text-gray-700">备注</label>
              <input type="text" value={formNotes} onChange={(e) => setFormNotes(e.target.value)}
                placeholder="如：2025 年报分红 10 派 280.24（含税）/ 特别股息" className={inputCls} />
            </div>
          </div>
          {formShares && formDps && (
            <p className="mt-3 text-sm text-blue-700">
              每股股息（税后）= 到账 ÷ 数量 = {getMarketCurrency(formMarket)}
              {((parseFloat(formDps) || 0) / (parseFloat(formShares) || 0)).toFixed(4)}
              {Number.isFinite((parseFloat(formDps) || 0) / (parseFloat(formShares) || 0)) ? '' : '（请填数量）'}
            </p>
          )}
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={saving}
            className="mt-4 rounded-lg bg-blue-600 px-6 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {saving ? '保存中...' : '保存'}
          </button>
        </form>
      )}

      {/* 合并后的单一股息明细 */}
      {loading ? (
        <div className="rounded-lg bg-white p-6 text-sm text-gray-400 shadow">加载中...</div>
      ) : items.length === 0 ? (
        <div className="rounded-lg bg-white p-8 text-center shadow">
          <p className="text-sm text-gray-400">
            还没有股息记录。茅台每年分红两次，别忘了记下来——巴菲特说的「持股收息」就是这件事。
          </p>
        </div>
      ) : (
        <div className="rounded-lg bg-white shadow">
          {/* 顶部第一行：市场筛选 */}
          <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-5 py-3">
            <label htmlFor="dividend-market-filter" className="text-sm text-gray-500">市场</label>
            <select
              id="dividend-market-filter"
              value={marketFilter}
              onChange={(e) => setMarketFilter(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value={MARKET_FILTER_ALL}>全部市场</option>
              {MARKET_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <span className="text-xs text-gray-400">共 {visible.length} 项</span>
          </div>

          {/* 顶部第二行：随筛选联动的合计 */}
          <div data-testid="dividend-totals" className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-3 text-sm">
            <div className="flex flex-wrap gap-4">
              <span className="text-gray-500">
                合计: <span className="font-semibold text-red-700">{totals.currency}{formatNumber(totals.total)}</span>
              </span>
              <span className="text-gray-400">{totals.count} 条</span>
            </div>
            <span className="text-xs text-gray-400">
              {totals.convertedToCny ? '全部市场 · 按当日汇率折合人民币' : `${marketFilter} · 原币 ${totals.currency}`}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  {['标的', '市场', '数量', '到账金额（税后）', '每股股息（税后）', '发放日期', '备注', '操作'].map((h) => (
                    <th key={h} className={`px-3 py-2 text-xs font-medium uppercase tracking-wider text-gray-500 ${h === '标的' || h === '市场' || h === '备注' || h === '发放日期' || h === '操作' ? 'text-left' : 'text-right'}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {visible.map((d) => (
                  <DividendRow key={d.id} item={d} onDelete={handleDelete} onUpdate={handleUpdate} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
