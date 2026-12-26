'use client'

import { useState } from 'react'
import { ClosedOption } from '@/lib/api'
import { formatNumber, formatShares, profitColor, getMarketCurrency } from '@/lib/portfolio-format'
import NotesCell from './NotesCell'
import EditCell from './EditCell'

export default function ClosedOptionTable({ items, onDelete, onUpdate }: { items: ClosedOption[]; onDelete: (id: number) => void; onUpdate: (id: number, data: any) => Promise<void> }) {
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editData, setEditData] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  const startEdit = (item: ClosedOption) => {
    setEditingId(item.id)
    setEditData({
      underlying_code: item.underlying_code || '',
      contract_code: item.contract_code || '',
      direction: item.direction || '',
      strike_price: item.strike_price !== null ? String(item.strike_price) : '',
      contracts: String(item.contracts ?? ''),
      multiplier: String(item.multiplier ?? '100'),
      open_premium: item.open_premium !== null ? String(item.open_premium) : '',
      close_premium: item.close_premium !== null ? String(item.close_premium) : '',
      open_date: item.open_date || '',
      close_date: item.close_date || '',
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
          if (k === 'strike_price' || k === 'contracts' || k === 'multiplier' || k === 'open_premium' || k === 'close_premium' || k === 'fee') {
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
    return <div className="px-4 py-6 text-center text-xs text-gray-400">暂无已清仓期权记录</div>
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 sticky top-0">
          <tr>
            <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">标的代码</th>
            <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">市场</th>
            <th className="px-3 py-2 text-left text-xs font-medium text-gray-500">合约代码</th>
            <th className="px-3 py-2 text-center text-xs font-medium text-gray-500">方向</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">行权价</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">开仓日</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">平仓日</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">合约数</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">乘数</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">开仓权利金/股</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">平仓权利金/股</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">开仓总额</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">平仓总额</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">手续费</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">净权利金盈亏</th>
            <th className="px-3 py-2 text-right text-xs font-medium text-gray-500">保证金</th>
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
                  {isEditing ? <EditCell value={editData.underlying_code || ''} onChange={v => setEditData({...editData, underlying_code: v})} /> : item.underlying_code}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-xs text-gray-700">
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{item.market}</span>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-xs text-gray-700">
                  {isEditing ? <EditCell value={editData.contract_code || ''} onChange={v => setEditData({...editData, contract_code: v})} /> : item.contract_code}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-center text-xs text-gray-700">
                  {isEditing ? (
                    <select value={editData.direction || ''} onChange={e => setEditData({...editData, direction: e.target.value})} className="rounded border border-gray-300 px-1 py-0.5 text-xs">
                      <option value="">-</option>
                      <option value="Sell Put">Sell Put</option>
                      <option value="Sell Call">Sell Call</option>
                      <option value="Buy Put">Buy Put</option>
                      <option value="Buy Call">Buy Call</option>
                    </select>
                  ) : (item.direction || '-')}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">
                  {isEditing ? <EditCell value={editData.strike_price || ''} onChange={v => setEditData({...editData, strike_price: v})} type="number" /> : (item.strike_price !== null ? `${cs}${formatNumber(item.strike_price)}` : '-')}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-500">
                  {isEditing ? <input type="date" value={editData.open_date || ''} onChange={e => setEditData({...editData, open_date: e.target.value})} className="rounded border border-gray-300 px-1 py-0.5 text-xs" /> : (item.open_date || '-')}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-500">
                  {isEditing ? <input type="date" value={editData.close_date || ''} onChange={e => setEditData({...editData, close_date: e.target.value})} className="rounded border border-gray-300 px-1 py-0.5 text-xs" /> : (item.close_date || '-')}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">
                  {isEditing ? <EditCell value={editData.contracts || ''} onChange={v => setEditData({...editData, contracts: v})} type="number" /> : formatShares(item.contracts)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-500">
                  {isEditing ? <EditCell value={editData.multiplier || ''} onChange={v => setEditData({...editData, multiplier: v})} type="number" /> : item.multiplier}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">
                  {isEditing ? <EditCell value={editData.open_premium || ''} onChange={v => setEditData({...editData, open_premium: v})} type="number" /> : (item.open_premium !== null ? `${cs}${formatNumber(item.open_premium)}` : '-')}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">
                  {isEditing ? <EditCell value={editData.close_premium || ''} onChange={v => setEditData({...editData, close_premium: v})} type="number" /> : (item.close_premium !== null ? `${cs}${formatNumber(item.close_premium)}` : '-')}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">{item.open_total !== null ? `${cs}${formatNumber(item.open_total)}` : '-'}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">{item.close_total !== null ? `${cs}${formatNumber(item.close_total)}` : '-'}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-900">
                  {isEditing ? <EditCell value={editData.fee || ''} onChange={v => setEditData({...editData, fee: v})} type="number" /> : (item.fee !== null && item.fee !== 0 ? `${cs}${formatNumber(item.fee)}` : '-')}
                </td>
                <td className={`whitespace-nowrap px-3 py-2 text-right text-xs font-semibold ${profitColor(item.net_premium)}`}>
                  {item.net_premium !== null ? (item.net_premium >= 0 ? '+' : '-') + cs + formatNumber(Math.abs(item.net_premium)) : '-'}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-gray-500">{item.margin !== null ? `${cs}${formatNumber(item.margin)}` : '-'}</td>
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
