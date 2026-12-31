'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  addAccountProfit,
  deleteAccountProfit,
  getAccountProfits,
  updateAccountProfit,
  AccountProfit,
} from '@/lib/api'
import { calcYearlyProfitTotals } from '@/lib/portfolio-calc'
import { formatCurrency, formatNumber, profitColor } from '@/lib/portfolio-format'

const CURRENCY_OPTIONS = [
  { code: 'CNY', label: '人民币 (CNY)', symbol: '¥' },
  { code: 'USD', label: '美元 (USD)', symbol: '$' },
  { code: 'HKD', label: '港币 (HKD)', symbol: 'HK$' },
] as const

const currencySymbol = (code: string) =>
  CURRENCY_OPTIONS.find((c) => c.code === code)?.symbol ?? code

/**
 * 账户收益面板：年度 × 账户 × 币种的手动盈亏台账。
 *
 * 金额按录入币种原样展示，人民币折算与合计由后端统一用实时汇率算好
 * （与持仓/清仓/股息同源），前端只负责展示——四个区块的汇率口径才不会漂移。
 */
export default function AccountProfitPanel() {
  const [items, setItems] = useState<AccountProfit[]>([])
  const [rates, setRates] = useState<Record<string, number> | null>(null)
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')

  // 表单状态
  const [formYear, setFormYear] = useState(String(new Date().getFullYear()))
  const [formAccount, setFormAccount] = useState('')
  const [formProfit, setFormProfit] = useState('')
  const [formCurrency, setFormCurrency] = useState('CNY')
  const [formNotes, setFormNotes] = useState('')
  const [saving, setSaving] = useState(false)

  // 行内编辑状态
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editData, setEditData] = useState<Record<string, string>>({})
  const [savingEdit, setSavingEdit] = useState(false)

  // 筛选状态：'' 表示「全部」
  const [filterYear, setFilterYear] = useState('')
  const [filterAccount, setFilterAccount] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getAccountProfits()
      setItems(data.items)
      setRates(data.rates ?? null)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    const yearNum = parseInt(formYear, 10)
    const profitNum = parseFloat(formProfit)
    if (!formAccount.trim()) { setError('账户名称必填'); return }
    if (isNaN(yearNum)) { setError('年度必须是整数'); return }
    if (isNaN(profitNum)) { setError('盈亏金额必须是数字（亏损用负号）'); return }
    setSaving(true)
    setError('')
    try {
      await addAccountProfit({
        year: yearNum,
        account: formAccount.trim(),
        profit: profitNum,
        currency: formCurrency,
        notes: formNotes || undefined,
      })
      setShowForm(false)
      setFormAccount(''); setFormProfit(''); setFormNotes('')
      await load()
    } catch (err: any) {
      setError('添加失败: ' + (err?.message || String(err)))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除这条账户收益记录？')) return
    try { await deleteAccountProfit(id); await load() } catch { setError('删除失败') }
  }

  const startEdit = (item: AccountProfit) => {
    setEditingId(item.id)
    setEditData({
      year: String(item.year),
      account: item.account || '',
      profit: String(item.profit ?? ''),
      currency: item.currency || 'CNY',
      notes: item.notes || '',
    })
  }

  const cancelEdit = () => { setEditingId(null); setEditData({}) }

  const saveEdit = async (id: number) => {
    const payload: any = {}
    for (const [k, v] of Object.entries(editData)) {
      if (v === '') continue
      if (k === 'year') {
        const n = parseInt(v, 10)
        if (isNaN(n)) { setError('年度必须是整数'); return }
        payload[k] = n
      } else if (k === 'profit') {
        const n = parseFloat(v)
        if (isNaN(n)) { setError('盈亏金额必须是数字'); return }
        payload[k] = n
      } else {
        payload[k] = v
      }
    }
    setSavingEdit(true)
    try {
      await updateAccountProfit(id, payload)
      cancelEdit()
      await load()
    } catch (err: any) {
      setError('保存失败: ' + (err?.message || String(err)))
    } finally {
      setSavingEdit(false)
    }
  }

  const inputCls = 'w-full rounded border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none'

  // 筛选：年度/账户均为前端过滤（数据量小），汇总随之联动
  const years = Array.from(new Set(items.map((i) => i.year))).sort((a, b) => b - a)
  const accounts = Array.from(new Set(items.map((i) => i.account)))
  const filtered = items.filter(
    (i) =>
      (!filterYear || String(i.year) === filterYear) &&
      (!filterAccount || i.account === filterAccount)
  )
  // 汇总口径：仅统计筛选后可见记录的折人民币金额
  const filteredTotalCny = filtered.reduce(
    (s, i) => s + (i.profit_cny ?? 0),
    0
  )
  // 年度盈亏汇总（不随筛选联动，始终是全部账户口径）
  const yearlyTotals = useMemo(() => calcYearlyProfitTotals(items), [items])

  return (
    <div className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-800">账户收益</h2>
          <p className="text-xs text-gray-400">
            按年度记录各账户的盈亏（券商账单核对后手动录入），合计按实时汇率统一折算人民币
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-blue-700"
        >
          {showForm ? '取消' : '记一笔'}
        </button>
      </div>

      {/* 年度盈亏汇总图（模块最上方，全部账户口径） */}
      {!loading && yearlyTotals.length > 0 && (
        <div className="mb-4 rounded-lg bg-white p-5 shadow">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-700">年度盈亏汇总（全部账户，折人民币）</h3>
            <span className="text-xs text-gray-400">红正绿负</span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearlyTotals}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="year" />
                <YAxis tickFormatter={(v) => formatNumber(Number(v), 0)} />
                <Tooltip
                  formatter={(v) => [
                    (Number(v) >= 0 ? '+' : '') + formatCurrency(Number(v)),
                    '当年盈亏（折人民币）',
                  ]}
                  labelFormatter={(y) => `${y} 年`}
                />
                <Bar dataKey="total" radius={[4, 4, 0, 0]}>
                  {yearlyTotals.map((d) => (
                    <Cell key={d.year} fill={d.total >= 0 ? '#dc2626' : '#16a34a'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 汇总卡片（随筛选联动） */}
      {!loading && items.length > 0 && (
        <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-lg bg-white p-5 shadow">
            <div className="text-sm text-gray-500">
              {filterYear || filterAccount ? '当前筛选盈亏（人民币）' : '累计盈亏（人民币）'}
            </div>
            <div className={`mt-1 text-2xl font-bold ${profitColor(filteredTotalCny)}`}>
              {(filteredTotalCny >= 0 ? '+' : '') + formatCurrency(filteredTotalCny)}
            </div>
            {(filterYear || filterAccount) && (
              <p className="mt-1 text-xs text-gray-400">
                {filterYear && `${filterYear} 年`}
                {filterYear && filterAccount && ' · '}
                {filterAccount && filterAccount}
                {` · ${filtered.length} 条`}
              </p>
            )}
          </div>
          <div className="rounded-lg bg-white p-5 shadow">
            <div className="text-sm text-gray-500">记录数{filterYear || filterAccount ? '（筛选后）' : ''}</div>
            <div className="mt-1 text-2xl font-bold text-gray-900">
              {filtered.length}
              <span className="ml-1 text-sm font-normal text-gray-400">/ {items.length} 条</span>
            </div>
          </div>
          <div className="rounded-lg bg-white p-5 shadow">
            <div className="text-sm text-gray-500">折算汇率（→ CNY）</div>
            <div className="mt-1 text-sm font-medium text-gray-900">
              {rates ? (
                <>
                  <div>USD {formatNumber(rates.USD, 4)}</div>
                  <div>HKD {formatNumber(rates.HKD, 4)}</div>
                </>
              ) : '-'}
            </div>
          </div>
        </div>
      )}

      {/* 添加表单 */}
      {showForm && (
        <form onSubmit={handleAdd} className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">年度</label>
              <input type="number" value={formYear} onChange={(e) => setFormYear(e.target.value)}
                required min="1990" max="2100" placeholder="2026" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">账户名称</label>
              <input type="text" value={formAccount} onChange={(e) => setFormAccount(e.target.value)}
                required placeholder="如：A股账户 / 老虎证券" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">盈亏金额</label>
              <input type="number" value={formProfit} onChange={(e) => setFormProfit(e.target.value)}
                required step="0.01" placeholder="亏损填负数，如 -1200.50" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">货币</label>
              <select value={formCurrency} onChange={(e) => setFormCurrency(e.target.value)} className={inputCls}>
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">备注（可选）</label>
              <input type="text" value={formNotes} onChange={(e) => setFormNotes(e.target.value)}
                placeholder="如：含港股通打新收益" className={inputCls} />
            </div>
          </div>
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={saving}
            className="mt-4 rounded-lg bg-blue-600 px-6 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {saving ? '保存中...' : '保存'}
          </button>
        </form>
      )}

      {/* 筛选框：年度 / 账户，默认全部 */}
      {!loading && items.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 focus:border-blue-500 focus:outline-none"
          >
            <option value="">全部年度</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>{y} 年</option>
            ))}
          </select>
          <select
            value={filterAccount}
            onChange={(e) => setFilterAccount(e.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 focus:border-blue-500 focus:outline-none"
          >
            <option value="">全部账户</option>
            {accounts.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
          {(filterYear || filterAccount) && (
            <button
              onClick={() => { setFilterYear(''); setFilterAccount('') }}
              className="text-xs text-blue-600 hover:text-blue-800 hover:underline"
            >
              清除筛选
            </button>
          )}
        </div>
      )}

      {/* 明细表 */}
      {loading ? (
        <div className="rounded-lg bg-white p-6 text-sm text-gray-400 shadow">加载中...</div>
      ) : items.length === 0 ? (
        <div className="rounded-lg bg-white p-8 text-center shadow">
          <p className="text-sm text-gray-400">
            还没有账户收益记录。每年年底对着券商账单录一笔，多年后回看复利的形状。
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg bg-white p-8 text-center shadow">
          <p className="text-sm text-gray-400">当前筛选条件下没有记录</p>
        </div>
      ) : (
        <div className="rounded-lg bg-white shadow">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  {['年度', '账户名称', '盈亏金额', '货币', '折人民币', '备注', '操作'].map((h) => (
                    <th key={h} className={`px-4 py-3 text-xs font-medium uppercase tracking-wider text-gray-500 ${h === '账户名称' || h === '备注' || h === '操作' ? 'text-left' : 'text-right'}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filtered.map((item) => {
                  const isEditing = editingId === item.id
                  return (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium text-gray-900">
                        {isEditing ? (
                          <input type="number" value={editData.year} onChange={(e) => setEditData({ ...editData, year: e.target.value })}
                            min="1990" max="2100" className="w-20 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-500 focus:outline-none" />
                        ) : item.year}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-left text-sm text-gray-700">
                        {isEditing ? (
                          <input type="text" value={editData.account} onChange={(e) => setEditData({ ...editData, account: e.target.value })}
                            className="w-32 rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-500 focus:outline-none" />
                        ) : item.account}
                      </td>
                      <td className={`whitespace-nowrap px-4 py-3 text-right text-sm font-semibold ${profitColor(item.profit)}`}>
                        {isEditing ? (
                          <input type="number" value={editData.profit} onChange={(e) => setEditData({ ...editData, profit: e.target.value })}
                            step="0.01" className="w-28 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-500 focus:outline-none" />
                        ) : (item.profit >= 0 ? '+' : '') + currencySymbol(item.currency) + formatNumber(item.profit, 2)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-700">
                        {isEditing ? (
                          <select value={editData.currency} onChange={(e) => setEditData({ ...editData, currency: e.target.value })}
                            className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-500 focus:outline-none">
                            {CURRENCY_OPTIONS.map((c) => (
                              <option key={c.code} value={c.code}>{c.code}</option>
                            ))}
                          </select>
                        ) : item.currency}
                      </td>
                      <td className={`whitespace-nowrap px-4 py-3 text-right text-sm ${profitColor(item.profit_cny)}`}>
                        {item.profit_cny !== null
                          ? (item.profit_cny >= 0 ? '+' : '') + formatCurrency(item.profit_cny)
                          : <span className="text-gray-400" title="汇率暂不可用">-</span>}
                      </td>
                      <td className="px-4 py-3 text-left text-sm text-gray-700">
                        {isEditing ? (
                          <input type="text" value={editData.notes} onChange={(e) => setEditData({ ...editData, notes: e.target.value })}
                            placeholder="备注" className="w-28 rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-500 focus:outline-none" />
                        ) : (item.notes ? (
                          <span className="text-gray-700" title={item.notes}>
                            {item.notes.length > 16 ? item.notes.slice(0, 16) + '…' : item.notes}
                          </span>
                        ) : <span className="text-gray-400">-</span>)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-center text-sm">
                        {isEditing ? (
                          <div className="flex items-center justify-center gap-2">
                            <button onClick={() => saveEdit(item.id)} disabled={savingEdit}
                              className="rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50">{savingEdit ? '保存中' : '保存'}</button>
                            <button onClick={cancelEdit}
                              className="rounded bg-gray-200 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-300">取消</button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center gap-3">
                            <button onClick={() => startEdit(item)} className="text-blue-600 hover:text-blue-800 hover:underline">编辑</button>
                            <button onClick={() => handleDelete(item.id)} className="text-red-600 hover:text-red-800 hover:underline">删除</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              {/* 合计行：与筛选联动，折人民币口径同后端（逐条 profit_cny 求和） */}
              <tfoot className="border-t-2 border-gray-200 bg-gray-50">
                <tr>
                  <td colSpan={4} className="px-4 py-3 text-right text-sm font-medium text-gray-500">
                    合计（折算人民币，{filtered.length} 条）
                  </td>
                  <td className={`px-4 py-3 text-right text-sm font-bold ${profitColor(filteredTotalCny)}`}>
                    {(filteredTotalCny >= 0 ? '+' : '') + formatCurrency(filteredTotalCny)}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
      {error && !showForm && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
