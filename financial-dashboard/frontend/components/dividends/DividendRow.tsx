'use client'

import { useState } from 'react'
import type { Dividend } from '@/lib/api'
import { formatNumber, getMarketCurrency } from '@/lib/portfolio-format'

/**
 * 单条股息记录（含行内编辑）。
 *
 * 编辑态录入的是「到账金额」而不是每股股息——用户手上只有券商的到账数字，
 * 让用户自己算除法会引入四舍五入误差。存库时反推 dividend_per_share，
 * 编辑框旁边实时显示反推结果，让用户能立刻看出填错了没有。
 */
export default function DividendRow({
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
  const [total, setTotal] = useState(item.total !== null ? String(item.total) : '')
  const [payDate, setPayDate] = useState(item.pay_date?.slice(0, 10) || '')
  const [notes, setNotes] = useState(item.notes || '')
  const [saving, setSaving] = useState(false)

  const cs = getMarketCurrency(item.market)

  const handleSave = async () => {
    setSaving(true)
    try {
      const sharesNum = parseFloat(shares) || 0
      const totalNum = parseFloat(total)
      // 存库口径：dividend_per_share = 到账金额 / 数量
      const dps = totalNum && sharesNum > 0 ? totalNum / sharesNum : undefined
      await onUpdate(item.id, {
        shares: sharesNum,
        dividend_per_share: dps,
        pay_date: payDate || undefined,
        notes,
      })
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  if (editing) {
    const sharesNum = parseFloat(shares) || 0
    const totalNum = parseFloat(total) || 0
    const dpsDerived = sharesNum > 0 && totalNum > 0 ? totalNum / sharesNum : null
    return (
      <tr className="bg-blue-50/50">
        <td className="whitespace-nowrap px-3 py-2 text-sm font-medium text-gray-900">
          {item.name} <span className="text-xs text-gray-400">{item.code}</span>
        </td>
        <td className="whitespace-nowrap px-3 py-2 text-sm text-gray-700">
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{item.market}</span>
        </td>
        <td className="px-3 py-2 text-right">
          <input type="number" value={shares} onChange={(e) => setShares(e.target.value)} step="1" min="0"
            className="w-24 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-500 focus:outline-none" />
        </td>
        <td className="px-3 py-2 text-right">
          {/* 到账金额：券商记录的原始数据 */}
          <input type="number" value={total} onChange={(e) => setTotal(e.target.value)} step="0.01" min="0"
            placeholder="到账金额"
            className="w-28 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-blue-500 focus:outline-none" />
        </td>
        <td className="whitespace-nowrap px-3 py-2 text-right text-sm text-gray-500">
          {cs}{formatNumber(dpsDerived, 4)}
          <span className="ml-1 text-[10px] text-gray-400">← 反推</span>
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
      <td className="whitespace-nowrap px-3 py-2 text-sm text-gray-700">
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{item.market}</span>
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right text-sm text-gray-700">{formatNumber(item.shares, 0)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-right text-sm font-semibold text-red-700">{cs}{formatNumber(item.total)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-right text-sm text-gray-500" title="到账金额 ÷ 数量">
        {cs}{formatNumber(item.dividend_per_share, 4)}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-sm text-gray-700">{item.pay_date?.slice(0, 10) || '-'}</td>
      <td className="max-w-48 truncate px-3 py-2 text-sm text-gray-600" title={item.notes || ''}>{item.notes || '-'}</td>
      <td className="whitespace-nowrap px-3 py-2 text-center">
        <button onClick={() => setEditing(true)} className="text-xs text-blue-600 hover:underline">编辑</button>
        <button onClick={() => onDelete(item.id)} className="ml-2 text-xs text-red-500 hover:underline">删除</button>
      </td>
    </tr>
  )
}
