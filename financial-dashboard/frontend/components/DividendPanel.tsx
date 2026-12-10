'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  getDividends,
  addDividend,
  updateDividend,
  deleteDividend,
  getPortfolioSummary,
  Dividend,
  PortfolioSummary,
} from '@/lib/api'
import { formatNumber, getMarketCurrency, getMarketRate } from '@/lib/portfolio-format'
import DividendRow from '@/components/dividends/DividendRow'

const MARKET_ORDER = ['A股', '港股', '美股']

/**
 * 股息收入面板。
 *
 * 按市场分组、各自币种展示，同时给出折算人民币的合计。折算用的是
 * portfolio summary 里的汇率——与持仓页共用同一来源，避免两页对同一笔
 * 股息给出不同的换算结果。
 */
export default function DividendPanel() {
  const [items, setItems] = useState<Dividend[]>([])
  const [summary, setSummary] = useState<PortfolioSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [formMarket, setFormMarket] = useState('A股')
  const [formCode, setFormCode] = useState('')
  const [formName, setFormName] = useState('')
  const [formShares, setFormShares] = useState('')
  const [formDps, setFormDps] = useState('')
  const [formDate, setFormDate] = useState('')
  const [formNotes, setFormNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [divs, sum] = await Promise.all([
        getDividends().catch(() => []),
        getPortfolioSummary().catch(() => null),
      ])
      setItems(divs)
      setSummary(sum)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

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
      await load()
    } catch (err: any) {
      setError('添加失败: ' + (err?.message || String(err)))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除这条股息记录？')) return
    await deleteDividend(id)
    await load()
  }

  const handleUpdate = async (id: number, data: Partial<Dividend>) => {
    await updateDividend(id, data)
    await load()
  }

  // 分市场统计（各自币种）
  const byMarket: Record<string, Dividend[]> = {}
  items.forEach((d) => {
    if (!byMarket[d.market]) byMarket[d.market] = []
    byMarket[d.market].push(d)
  })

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
                {MARKET_ORDER.map((m) => <option key={m} value={m}>{m}</option>)}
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

      {/* 分市场明细 */}
      {loading ? (
        <div className="rounded-lg bg-white p-6 text-sm text-gray-400 shadow">加载中...</div>
      ) : items.length === 0 ? (
        <div className="rounded-lg bg-white p-8 text-center shadow">
          <p className="text-sm text-gray-400">
            还没有股息记录。茅台每年分红两次，别忘了记下来——巴菲特说的「持股收息」就是这件事。
          </p>
        </div>
      ) : (
        MARKET_ORDER.map((market) => {
          const list = byMarket[market] || []
          if (list.length === 0) return null
          const cs = getMarketCurrency(market)
          const marketTotal = list.reduce((s, d) => s + (d.total || 0), 0)
          const marketTotalCny = marketTotal * getMarketRate(market, summary)
          return (
            <div key={market} className="mb-4 rounded-lg bg-white shadow">
              <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
                <h3 className="text-base font-bold text-gray-900">{market} 股息</h3>
                <div className="flex items-center gap-4 text-sm">
                  <span className="text-gray-500">
                    合计: <span className="font-semibold text-red-700">{cs}{formatNumber(marketTotal)}</span>
                    {market !== 'A股' && (
                      <span className="ml-2 text-xs text-gray-400">≈ ¥{formatNumber(marketTotalCny)}</span>
                    )}
                  </span>
                  <span className="text-gray-400">{list.length} 条</span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      {['标的', '数量', '到账金额（税后）', '每股股息（税后）', '发放日期', '备注', '操作'].map((h) => (
                        <th key={h} className={`px-3 py-2 text-xs font-medium uppercase tracking-wider text-gray-500 ${h === '标的' || h === '备注' || h === '发放日期' || h === '操作' ? 'text-left' : 'text-right'}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {list.map((d) => (
                      <DividendRow key={d.id} item={d} onDelete={handleDelete} onUpdate={handleUpdate} />
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        })
      )}
    </div>
  )
}
