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

const MARKET_ORDER = ['A股', '港股', '美股']

function getMarketCurrency(market: string): string {
  if (market === '港股') return 'HK$'
  if (market === '美股') return 'US$'
  return '¥'
}

function getMarketRate(market: string, summary: PortfolioSummary | null): number {
  if (!summary?.exchange_rates) return 1.0
  if (market === '港股') return summary.exchange_rates.HKD_CNY || 1.0
  if (market === '美股') return summary.exchange_rates.USD_CNY || 1.0
  return 1.0
}

function fmtNum(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined) return '-'
  return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

function profitColor(v: number | null | undefined): string {
  if (v === null || v === undefined) return 'text-gray-400'
  return v >= 0 ? 'text-red-600' : 'text-green-600'
}

/** 单条股息行（含行内编辑） */
function DividendRow({
  item,
  onDelete,
  onUpdate,
}: {
  item: Dividend
  onDelete: (id: number) => void
  onUpdate: (id: number, data: Partial<Dividend>) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [shares, setShares] = useState(String(item.shares ?? ''))
  const [dps, setDps] = useState(item.dividend_per_share !== null ? String(item.dividend_per_share) : '')
  const [payDate, setPayDate] = useState(item.pay_date?.slice(0, 10) || '')
  const [notes, setNotes] = useState(item.notes || '')
  const [saving, setSaving] = useState(false)

  const cs = getMarketCurrency(item.market)

  const handleSave = async () => {
    setSaving(true)
    try {
      await onUpdate(item.id, {
        shares: parseFloat(shares) || 0,
        dividend_per_share: dps === '' ? undefined : parseFloat(dps),
        pay_date: payDate || undefined,
        notes,
      })
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  if (editing) {
    return (
      <tr className="bg-blue-50/50">
        <td className="whitespace-nowrap px-3 py-2 text-sm font-medium text-gray-900">
          {item.name} <span className="text-xs text-gray-400">{item.code}</span>
        </td>
        <td className="px-3 py-2 text-right">
          <input type="number" value={shares} onChange={(e) => setShares(e.target.value)} step="1" min="0"
            className="w-24 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-500 focus:outline-none" />
        </td>
        <td className="px-3 py-2 text-right">
          <input type="number" value={dps} onChange={(e) => setDps(e.target.value)} step="0.0001" min="0"
            className="w-28 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-500 focus:outline-none" />
        </td>
        <td className="px-3 py-2 text-right text-sm font-semibold text-gray-900">
          {shares && dps ? getMarketCurrency(item.market) + fmtNum((parseFloat(shares) || 0) * (parseFloat(dps) || 0)) : '-'}
        </td>
        <td className="px-3 py-2">
          <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)}
            className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-500 focus:outline-none" />
        </td>
        <td className="px-3 py-2">
          <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)}
            className="w-full min-w-32 rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-500 focus:outline-none" />
        </td>
        <td className="whitespace-nowrap px-3 py-2 text-center">
          <button onClick={handleSave} disabled={saving}
            className="text-xs font-medium text-blue-600 hover:underline disabled:opacity-50">
            {saving ? '...' : '保存'}
          </button>
          <button onClick={() => setEditing(false)} className="ml-2 text-xs text-gray-500 hover:underline">
            取消
          </button>
        </td>
      </tr>
    )
  }

  return (
    <tr className="hover:bg-gray-50">
      <td className="whitespace-nowrap px-3 py-2 text-sm font-medium text-gray-900">
        {item.name} <span className="text-xs text-gray-400">{item.code}</span>
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right text-sm text-gray-700">{fmtNum(item.shares, 0)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-right text-sm text-gray-700">{cs}{fmtNum(item.dividend_per_share, 4)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-right text-sm font-semibold text-red-700">{cs}{fmtNum(item.total)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-sm text-gray-700">{item.pay_date?.slice(0, 10) || '-'}</td>
      <td className="max-w-48 truncate px-3 py-2 text-sm text-gray-600" title={item.notes || ''}>{item.notes || '-'}</td>
      <td className="whitespace-nowrap px-3 py-2 text-center">
        <button onClick={() => setEditing(true)} className="text-xs text-blue-600 hover:underline">编辑</button>
        <button onClick={() => onDelete(item.id)} className="ml-2 text-xs text-red-500 hover:underline">删除</button>
      </td>
    </tr>
  )
}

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
      await addDividend({
        code: formCode,
        name: formName,
        market: formMarket,
        shares: parseFloat(formShares) || 0,
        dividend_per_share: formDps ? parseFloat(formDps) : undefined,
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

  const handleUpdate = async (id: number, data: any) => {
    await updateDividend(id, data)
    await load()
  }

  // 分市场统计（各自币种）
  const byMarket: Record<string, Dividend[]> = {}
  items.forEach((d) => {
    if (!byMarket[d.market]) byMarket[d.market] = []
    byMarket[d.market].push(d)
  })

  // 人民币合计
  const totalCny = items.reduce((s, d) => s + ((d.total || 0) * getMarketRate(d.market, summary)), 0)
  const currentYear = new Date().getFullYear()
  const yearTotalCny = items
    .filter((d) => d.pay_date?.startsWith(String(currentYear)))
    .reduce((s, d) => s + ((d.total || 0) * getMarketRate(d.market, summary)), 0)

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

      {/* 总览卡片 */}
      {items.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="rounded-lg border-2 border-red-100 bg-red-50 p-4">
            <div className="text-sm text-gray-600">累计股息（人民币）</div>
            <div className="mt-1 text-2xl font-bold text-red-700">{fmtNum(totalCny)}</div>
          </div>
          <div className="rounded-lg bg-white p-4 shadow">
            <div className="text-sm text-gray-600">{currentYear} 年股息（人民币）</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">{fmtNum(yearTotalCny)}</div>
          </div>
          <div className="rounded-lg bg-white p-4 shadow">
            <div className="text-sm text-gray-600">记录数</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">
              {items.length} 条
              <span className="ml-2 text-sm font-normal text-gray-400">
                (A股{byMarket['A股']?.length || 0} + 港股{byMarket['港股']?.length || 0} + 美股{byMarket['美股']?.length || 0})
              </span>
            </div>
          </div>
          <div className="rounded-lg bg-white p-4 shadow">
            <div className="text-sm text-gray-600">股息率（年 / 当前市值）</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">
              {summary && summary.grand_total > 0 && yearTotalCny > 0
                ? (yearTotalCny / summary.grand_total * 100).toFixed(2) + '%'
                : '-'}
            </div>
          </div>
        </div>
      )}

      {/* 添加表单 */}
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
                每股股息（{getMarketCurrency(formMarket)}）
              </label>
              <input type="number" value={formDps} onChange={(e) => setFormDps(e.target.value)} step="0.0001" min="0"
                placeholder="28.0242" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">发放日期</label>
              <input type="date" value={formDate} onChange={(e) => setFormDate(e.target.value)} className={inputCls} />
            </div>
            <div className="md:col-span-6">
              <label className="mb-1 block text-sm font-medium text-gray-700">备注</label>
              <input type="text" value={formNotes} onChange={(e) => setFormNotes(e.target.value)}
                placeholder="如：2025 年报分红 10 派 280.24 / 特别股息" className={inputCls} />
            </div>
          </div>
          {formShares && formDps && (
            <p className="mt-3 text-sm text-blue-700">
              预计到账：{getMarketCurrency(formMarket)}{fmtNum((parseFloat(formShares) || 0) * (parseFloat(formDps) || 0))}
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
                    合计: <span className="font-semibold text-red-700">{cs}{fmtNum(marketTotal)}</span>
                    {market !== 'A股' && (
                      <span className="ml-2 text-xs text-gray-400">≈ ¥{fmtNum(marketTotalCny)}</span>
                    )}
                  </span>
                  <span className="text-gray-400">{list.length} 条</span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      {['标的', '数量', '每股股息', '到账金额', '发放日期', '备注', '操作'].map((h) => (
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
