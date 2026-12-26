'use client'

import { useState } from 'react'
import { addClosedOption } from '@/lib/api'
import { MARKET_OPTIONS } from '@/lib/portfolio-format'

export default function ClosedOptionForm({ market, onAdded }: { market?: string; onAdded: () => void }) {
  const [show, setShow] = useState(false)
  const [formMarket, setFormMarket] = useState(market || '美股')
  const [underlyingCode, setUnderlyingCode] = useState('')
  const [contractCode, setContractCode] = useState('')
  const [direction, setDirection] = useState('Sell Put')
  const [strikePrice, setStrikePrice] = useState('')
  const [contracts, setContracts] = useState('')
  const [multiplier, setMultiplier] = useState('100')
  const [openPremium, setOpenPremium] = useState('')
  const [closePremium, setClosePremium] = useState('')
  const [openDate, setOpenDate] = useState('')
  const [closeDate, setCloseDate] = useState('')
  const [fee, setFee] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!underlyingCode.trim() || !contractCode.trim() || !contracts.trim()) return
    setSaving(true)
    setErr('')
    try {
      await addClosedOption({
        underlying_code: underlyingCode.trim(),
        contract_code: contractCode.trim(),
        market: formMarket,
        direction: direction || undefined,
        strike_price: strikePrice ? parseFloat(strikePrice) : undefined,
        contracts: parseFloat(contracts),
        multiplier: multiplier ? parseFloat(multiplier) : 100,
        open_premium: openPremium ? parseFloat(openPremium) : undefined,
        close_premium: closePremium ? parseFloat(closePremium) : undefined,
        open_date: openDate || undefined,
        close_date: closeDate || undefined,
        fee: fee ? parseFloat(fee) : undefined,
        notes: notes || undefined,
      })
      setUnderlyingCode(''); setContractCode(''); setContracts(''); setStrikePrice('')
      setOpenPremium(''); setClosePremium(''); setOpenDate(''); setCloseDate(''); setFee(''); setNotes('')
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
        + 添加已清仓期权
      </button>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="mb-3 rounded-lg border border-purple-200 bg-purple-50 p-4">
      {err && <div className="mb-2 text-xs text-red-600">{err}</div>}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <select value={formMarket} onChange={e => setFormMarket(e.target.value)} aria-label="所属市场"
          className="rounded border border-gray-300 px-2 py-1 text-xs">
          {MARKET_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <input value={underlyingCode} onChange={e => setUnderlyingCode(e.target.value)} placeholder="标的代码" required className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input value={contractCode} onChange={e => setContractCode(e.target.value)} placeholder="合约代码" required className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <select value={direction} onChange={e => setDirection(e.target.value)} className="rounded border border-gray-300 px-2 py-1 text-xs">
          <option value="Sell Put">Sell Put</option>
          <option value="Sell Call">Sell Call</option>
          <option value="Buy Put">Buy Put</option>
          <option value="Buy Call">Buy Call</option>
        </select>
        <input type="number" value={strikePrice} onChange={e => setStrikePrice(e.target.value)} placeholder="行权价格" className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="number" value={contracts} onChange={e => setContracts(e.target.value)} placeholder="合约数量" required className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="number" value={multiplier} onChange={e => setMultiplier(e.target.value)} placeholder="合约乘数" className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="number" value={openPremium} onChange={e => setOpenPremium(e.target.value)} placeholder="开仓权利金/股" className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="number" value={closePremium} onChange={e => setClosePremium(e.target.value)} placeholder="平仓权利金/股" className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="date" value={openDate} onChange={e => setOpenDate(e.target.value)} className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="date" value={closeDate} onChange={e => setCloseDate(e.target.value)} className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input type="number" value={fee} onChange={e => setFee(e.target.value)} placeholder="手续费" className="rounded border border-gray-300 px-2 py-1 text-xs" />
        <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="备注" className="rounded border border-gray-300 px-2 py-1 text-xs" />
      </div>
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={() => setShow(false)} className="rounded bg-gray-200 px-3 py-1 text-xs text-gray-700">取消</button>
        <button type="submit" disabled={saving} className="rounded bg-purple-600 px-3 py-1 text-xs text-white disabled:opacity-50">{saving ? '保存中...' : '保存'}</button>
      </div>
    </form>
  )
}
