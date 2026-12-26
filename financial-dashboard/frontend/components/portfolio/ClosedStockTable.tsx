'use client'

import { useState } from 'react'
import { ClosedStock } from '@/lib/api'
import { formatNumber, formatShares, profitColor, getMarketCurrency } from '@/lib/portfolio-format'
import NotesCell from './NotesCell'
import EditCell from './EditCell'

export default function ClosedStockTable({ items, onDelete, onUpdate }: { items: ClosedStock[]; onDelete: (id: number) => void; onUpdate: (id: number, data: any) => Promise<void> }) {
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editData, setEditData] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  const startEdit = (item: ClosedStock) => {
    setEditingId(item.id)
    setEditData({
      code: item.code || '',
      name: item.name || '',
      shares: String(item.shares ?? ''),
      buy_price: item.buy_price !== null ? String(item.buy_price) : '',
      sell_price: item.sell_price !== null ? String(item.sell_price) : '',
      buy_date: item.buy_date || '',
      sell_date: item.sell_date || '',
      fee: item.fee !== null ? String(item.fee) : '',
      notes: item.notes || '',
    })
  }

  const cancelEdit = () => { setEditingId(null); setEditData({}) }

  const saveEdit = async (id: number) => {
    setSaving(true)
    try {
      const payload: any = {}
      for (const [k, v] of Object.entries(editData)) {
        if (v !== '') {
          if (k === 'shares' || k === 'buy_price' || k === 'sell_price' || k === 'fee') {
            payload[k] = parseFloat(v)
          } else {
            payload[k] = v
          }
        }
      }
      await onUpdate(id, payload)
      cancelEdit()
    } finally {
      setSaving(false)
    }
  }

  if (items.length === 0) {
    return <div className="px-4 py-6 text-center text-xs text-gray-400">暂无已清仓股票记录</div>
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 sticky top-0">
          <tr>
            <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">代码</th>
            <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">名称</th>
            <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">市场</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">买入日期</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">卖出日期</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">数量</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">买入均价</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">卖出均价</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">买入总额</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">卖出总额</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">手续费</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">盈亏</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">收益率</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">持有天数</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">年化</th>
            <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">备注</th>
            <th className="px-3 py-2 text-center text-xs font-medium text-gray-500">操作</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {items.map(item => {
            const isEditing = editingId === item.id
            const cs = getMarketCurrency(item.market)
            return (
              <tr key={item.id} className="hover:bg-gray-50">
                <td className="whitespace-nowrap px-3 py-2 text-xs font-medium text-gray-900">
                  {isEditing ? <EditCell value={editData.code || ''} onChange={v => setEditData({...editData, code: v})} /> : item.code}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-xs text-gray-700">
                  {isEditing ? <EditCell value={editData.name || ''} onChange={v => setEditData({...editData, name: v})} /> : item.name}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-xs text-gray-700">
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{item.market}</span>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-500">
                  {isEditing ? <input type="date" value={editData.buy_date || ''} onChange={e => setEditData({...editData, buy_date: e.target.value})} className="rounded border border-gray-300 px-1 py-0.5 text-xs" /> : (item.buy_date || '-')}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-500">
                  {isEditing ? <input type="date" value={editData.sell_date || ''} onChange={e => setEditData({...editData, sell_date: e.target.value})} className="rounded border border-gray-300 px-1 py-0.5 text-xs" /> : (item.sell_date || '-')}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">
                  {isEditing ? <EditCell value={editData.shares || ''} onChange={v => setEditData({...editData, shares: v})} type="number" /> : formatShares(item.shares)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">
                  {isEditing ? <EditCell value={editData.buy_price || ''} onChange={v => setEditData({...editData, buy_price: v})} type="number" /> : (item.buy_price !== null ? `${cs}${formatNumber(item.buy_price)}` : '-')}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">
                  {isEditing ? <EditCell value={editData.sell_price || ''} onChange={v => setEditData({...editData, sell_price: v})} type="number" /> : (item.sell_price !== null ? `${cs}${formatNumber(item.sell_price)}` : '-')}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">{item.buy_total !== null ? `${cs}${formatNumber(item.buy_total)}` : '-'}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">{item.sell_total !== null ? `${cs}${formatNumber(item.sell_total)}` : '-'}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">
                  {isEditing ? <EditCell value={editData.fee || ''} onChange={v => setEditData({...editData, fee: v})} type="number" /> : (item.fee !== null && item.fee !== 0 ? `${cs}${formatNumber(item.fee)}` : '-')}
                </td>
                <td className={`whitespace-nowrap px-3 py-2 text-right text-xs font-semibold ${profitColor(item.profit)}`}>
                  {item.profit !== null ? (item.profit >= 0 ? '+' : '-') + cs + formatNumber(Math.abs(item.profit)) : '-'}
                </td>
                <td className={`whitespace-nowrap px-3 py-2 text-right text-xs font-semibold ${profitColor(item.profit_rate)}`}>
                  {item.profit_rate !== null ? (item.profit_rate >= 0 ? '+' : '') + formatNumber(item.profit_rate) + '%' : '-'}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-500">{item.holding_days !== null ? item.holding_days + '天' : '-'}</td>
                <td className={`whitespace-nowrap px-3 py-2 text-right text-xs ${profitColor(item.annualized)}`}>
                  {item.annualized !== null ? (item.annualized >= 0 ? '+' : '') + formatNumber(item.annualized) + '%' : '-'}
                </td>
                <td className="px-3 py-2 text-left text-xs text-gray-700">
                  {isEditing ? <EditCell value={editData.notes || ''} onChange={v => setEditData({...editData, notes: v})} placeholder="备注" /> : <NotesCell notes={item.notes} />}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-center text-xs">
                  {isEditing ? (
                    <div className="flex items-center justify-center gap-1">
                      <button onClick={() => saveEdit(item.id)} disabled={saving} className="rounded bg-blue-600 px-1.5 py-0.5 text-xs text-white hover:bg-blue-700 disabled:opacity-50">{saving ? '...' : '保存'}</button>
                      <button onClick={cancelEdit} className="rounded bg-gray-200 px-1.5 py-0.5 text-xs text-gray-700 hover:bg-gray-300">取消</button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-2">
                      <button onClick={() => startEdit(item)} className="text-blue-600 hover:underline">编辑</button>
                      <button onClick={() => onDelete(item.id)} className="text-red-600 hover:underline">删除</button>
                    </div>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
