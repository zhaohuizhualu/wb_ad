'use client'

import { useState } from 'react'
import { addClosedStock } from '@/lib/api'
import { MARKET_OPTIONS } from '@/lib/portfolio-format'

export default function ClosedStockForm({ market, onAdded }: { market?: string; onAdded: () => void }) {
  const [show, setShow] = useState(false)
  const [formMarket, setFormMarket] = useState(market || MARKET_OPTIONS[0])
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [shares, setShares] = useState('')
  const [buyPrice, setBuyPrice] = useState('')
  const [sellPrice, setSellPrice] = useState('')
  const [buyDate, setBuyDate] = useState('')
  const [sellDate, setSellDate] = useState('')
  const [fee, setFee] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!code.trim() || !name.trim() || !shares.trim()) return
    setSaving(true)
    setErr('')
    try {
      await addClosedStock({
        code: code.trim(),
        name: name.trim(),
        market: formMarket,
        shares: parseFloat(shares),
        buy_price: buyPrice ? parseFloat(buyPrice) : undefined,
        sell_price: sellPrice ? parseFloat(sellPrice) : undefined,
        buy_date: buyDate || undefined,
        sell_date: sellDate || undefined,
        fee: fee ? parseFloat(fee) : undefined,
        notes: notes || undefined,
      })
      setCode(''); setName(''); setShares(''); setBuyPrice(''); setSellPrice('')
      setBuyDate(''); setSellDate(''); setFee(''); setNotes('')
      setShow(false)
      onAdded()
    } catch (e: any) {
      setErr(e?.message || String(e))
    } finally {
      setSaving(false)
    }
  }

  if (!show) {
    return (
      <button
        onClick={() => setShow(true)}
        className="mb-2 rounded-lg border border-dashed border-gray-300 px-3 py-1.5 text-xs text-gray-500 hover:border-blue-400 hover:text-blue-600"
      >
        + 添加已清仓股票
      </button>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="mb-3 rounded-lg border border-blue-200 bg-blue-50 p-4">
      {err && <div className="mb-2 text-xs text-red-600">{err}</div>}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <select value={formMarket} onChange={e => setFormMarket(e.target.value)} aria-label="所属市场"
          className="rounded border border-gray-300 px-2 py-1 text-xs">
          {MARKET_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <input value={code} onChange={e => setCode(e.target.value)} placeholder="股票代码" required className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input value={name} onChange={e => setName(e.target.value)} placeholder="股票名称" required className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="number" value={shares} onChange={e => setShares(e.target.value)} placeholder="买入数量" required className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="number" value={buyPrice} onChange={e => setBuyPrice(e.target.value)} placeholder="买入均价" className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="number" value={sellPrice} onChange={e => setSellPrice(e.target.value)} placeholder="卖出均价" className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="date" value={buyDate} onChange={e => setBuyDate(e.target.value)} placeholder="买入日期" className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="date" value={sellDate} onChange={e => setSellDate(e.target.value)} placeholder="卖出日期" className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="number" value={fee} onChange={e => setFee(e.target.value)} placeholder="手续费" className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="备注" className="rounded border border-gray-300 px-2 py-1 text-xs" />
      </div>
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={() => setShow(false)} className="rounded bg-gray-200 px-3 py-1 text-xs text-gray-700">取消</button>
        <button type="submit" disabled={saving} className="rounded bg-blue-600 px-3 py-1 text-xs text-white disabled:opacity-50">{saving ? '保存中...' : '保存'}</button>
      </div>
    </form>
  )
}
