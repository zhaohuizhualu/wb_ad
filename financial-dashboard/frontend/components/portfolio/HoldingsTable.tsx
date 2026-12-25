'use client'

import { useState } from 'react'
import type { PortfolioItem, PortfolioSummary } from '@/lib/api'
import { deletePortfolioItem, updatePortfolioItem } from '@/lib/api'
import {
  MARKET_OPTIONS,
  calcMarketValue,
  formatNumber,
  formatShares,
  getMarketCurrency,
  profitColor,
} from '@/lib/portfolio-format'
import {
  MARKET_FILTER_ALL,
  calcHoldingsTotals,
  filterHoldingsByMarket,
  sortHoldingsByCnyMarketValue,
} from '@/lib/portfolio-calc'
import NotesCell from './NotesCell'

interface HoldingsTableProps {
  items: PortfolioItem[]
  summary: PortfolioSummary | null
  /** 增删改后由页面重新拉取数据 */
  onChanged: () => Promise<void> | void
  onError: (message: string) => void
}

/**
 * 合并后的持仓板块：A股 / 港股 / 美股不再拆成三个区块，
 * 顶部第一行为市场筛选，第二行为随筛选联动的汇总（原币或折合人民币）。
 */
export default function HoldingsTable({ items, summary, onChanged, onError }: HoldingsTableProps) {
  const [marketFilter, setMarketFilter] = useState<string>(MARKET_FILTER_ALL)

  // 行内编辑状态
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editShares, setEditShares] = useState('')
  const [editCost, setEditCost] = useState('')
  const [editFee, setEditFee] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const filtered = filterHoldingsByMarket(items, marketFilter)
  const visibleItems = sortHoldingsByCnyMarketValue(filtered, summary)
  const totals = calcHoldingsTotals(items, summary, marketFilter)

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除这条持仓记录？')) return
    try {
      await deletePortfolioItem(id)
      await onChanged()
    } catch {
      onError('删除失败')
    }
  }

  const handleEditStart = (item: PortfolioItem) => {
    setEditingId(item.id)
    setEditShares(item.shares !== null ? String(item.shares) : '')
    setEditCost(item.avg_cost !== null ? String(item.avg_cost) : '')
    setEditFee(item.fee !== null ? String(item.fee) : '')
    setEditNotes(item.notes || '')
  }

  const handleEditCancel = () => {
    setEditingId(null)
    setEditShares('')
    setEditCost('')
    setEditFee('')
    setEditNotes('')
  }

  const handleEditSave = async (id: number) => {
    const sharesNum = parseFloat(editShares)
    const costNum = editCost ? parseFloat(editCost) : undefined
    const feeNum = editFee ? parseFloat(editFee) : undefined
    if (isNaN(sharesNum) || sharesNum < 0) { onError('持仓数量必须为非负数'); return }
    if (editCost && (isNaN(costNum!) || costNum! < 0)) { onError('平均成本必须为非负数'); return }
    setSavingEdit(true)
    try {
      const payload: { shares?: number; avg_cost?: number; fee?: number; notes?: string } = { shares: sharesNum }
      if (editCost) payload.avg_cost = costNum
      if (editFee) payload.fee = feeNum
      if (editNotes !== undefined) payload.notes = editNotes
      await updatePortfolioItem(id, payload)
      setEditingId(null)
      await onChanged()
    } catch (err: any) {
      onError('保存失败: ' + (err?.message || String(err)))
    } finally {
      setSavingEdit(false)
    }
  }

  return (
    <div className="rounded-lg bg-white shadow">
      {/* 顶部第一行：市场筛选 */}
      <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-6 py-4">
        <h2 className="text-lg font-bold text-gray-900">持仓</h2>
        <label htmlFor="holdings-market-filter" className="text-sm text-gray-500">市场</label>
        <select
          id="holdings-market-filter"
          value={marketFilter}
          onChange={(e) => setMarketFilter(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value={MARKET_FILTER_ALL}>全部市场</option>
          {MARKET_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <span className="text-xs text-gray-400">共 {visibleItems.length} 项</span>
      </div>

      {/* 顶部第二行：随筛选联动的汇总 */}
      <div data-testid="holdings-totals" className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-6 py-3 text-sm">
        <div className="flex flex-wrap gap-4">
          <span className="text-gray-500">市值: <span className="font-semibold text-gray-900">{totals.currency}{formatNumber(totals.marketValue, 2)}</span></span>
          <span className="text-gray-500">成本: <span className="font-semibold text-gray-900">{totals.currency}{formatNumber(totals.cost, 2)}</span></span>
          <span className="text-gray-500">盈亏: <span className={`font-semibold ${profitColor(totals.profitRate)}`}>
            {(totals.profit >= 0 ? '+' : '-')}{totals.currency}{formatNumber(Math.abs(totals.profit), 2)}
          </span></span>
          <span className={`font-semibold ${profitColor(totals.profitRate)}`}>
            {totals.profitRate !== null
              ? (totals.profitRate >= 0 ? '+' : '') + formatNumber(totals.profitRate, 2) + '%'
              : ''}
          </span>
        </div>
        <span className="text-xs text-gray-400">
          {totals.convertedToCny ? '全部市场 · 按当日汇率折合人民币' : `${marketFilter} · 原币 ${totals.currency}`}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">代码</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">名称</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">市场</th>
              <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">持仓数量</th>
              <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">平均成本</th>
              <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">最新价</th>
              <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">市值</th>
              <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">手续费</th>
              <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">盈亏</th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">备注</th>
              <th className="px-4 py-3 text-center text-xs font-medium uppercase tracking-wider text-gray-500">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {visibleItems.map((item) => {
              const isEditing = editingId === item.id
              const currencySymbol = getMarketCurrency(item.market)
              const marketValue = calcMarketValue(item)
              const costValue = item.avg_cost !== null && item.shares !== null ? item.avg_cost * item.shares : null
              const feeValue = item.fee || 0
              const profit = marketValue !== null && costValue !== null ? marketValue - costValue - feeValue : null
              const profitRate = profit !== null && costValue !== null && costValue > 0 ? (profit / costValue) * 100 : null
              return (
                <tr key={item.id} className="hover:bg-gray-50">
                  <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-gray-900">{item.code}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{item.name}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{item.market}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">
                    {isEditing ? (
                      <input type="number" value={editShares} onChange={(e) => setEditShares(e.target.value)} min="0" step="1" autoFocus
                        className="w-24 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                    ) : formatShares(item.shares)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">
                    {isEditing ? (
                      <input type="number" value={editCost} onChange={(e) => setEditCost(e.target.value)} min="0" step="0.01"
                        className="w-24 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                    ) : (item.avg_cost !== null ? `${currencySymbol}${formatNumber(item.avg_cost, 2)}` : '-')}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">
                    {item.last_price !== null ? (
                      <span>{currencySymbol}{formatNumber(item.last_price, 2)}<span className="ml-1 text-xs text-gray-400">({item.last_price_date})</span></span>
                    ) : '-'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-semibold text-gray-900">
                    {marketValue !== null ? `${currencySymbol}${formatNumber(marketValue, 2)}` : '-'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">
                    {isEditing ? (
                      <input type="number" value={editFee} onChange={(e) => setEditFee(e.target.value)} min="0" step="0.01"
                        className="w-24 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                    ) : (item.fee !== null && item.fee !== 0 ? `${currencySymbol}${formatNumber(item.fee, 2)}` : '-')}
                  </td>
                  <td className={`whitespace-nowrap px-4 py-3 text-right text-sm font-semibold ${profitColor(profitRate)}`}>
                    {profit !== null ? (
                      <span>{(profit >= 0 ? '+' : '')}{currencySymbol}{formatNumber(Math.abs(profit), 2)}
                        {profitRate !== null && <span className="ml-1 text-xs">({(profitRate >= 0 ? '+' : '') + formatNumber(profitRate, 2)}%)</span>}
                      </span>
                    ) : '-'}
                  </td>
                  <td className="px-4 py-3 text-left text-sm text-gray-700">
                    {isEditing ? (
                      <input type="text" value={editNotes} onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="备注"
                        className="w-28 rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                    ) : <NotesCell notes={item.notes} />}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-center text-sm">
                    {isEditing ? (
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => handleEditSave(item.id)} disabled={savingEdit}
                          className="rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50">{savingEdit ? '保存中' : '保存'}</button>
                        <button onClick={handleEditCancel}
                          className="rounded bg-gray-200 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-300">取消</button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center gap-3">
                        <button onClick={() => handleEditStart(item)} className="text-blue-600 hover:text-blue-800 hover:underline">编辑</button>
                        <button onClick={() => handleDelete(item.id)} className="text-red-600 hover:text-red-800 hover:underline">删除</button>
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
