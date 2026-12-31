'use client'

import { useEffect, useState } from 'react'
import { getValuation, ValuationResponse } from '@/lib/api'
import { formatPercent } from '@/lib/format'
import { currencyName, formatBigMoney as fmtBigMoney, dualCurrencyLabel } from '@/lib/money'
import RoughValuation from '@/components/valuation/RoughValuation'

function fmtNum(value: number | null | undefined, digits = 2, suffix = ''): string {
  if (value === null || value === undefined) return '-'
  return value.toFixed(digits) + suffix
}


export default function ValuationPanel({
  code,
  netProfit,
}: {
  code: string
  netProfit: number | null
}) {
  const [data, setData] = useState<ValuationResponse | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    getValuation(code)
      .then((res) => {
        if (active) setData(res)
      })
      .catch(() => {
        if (active) setData(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [code])

  if (loading) {
    return (
      <div className="mb-8 rounded-lg bg-white p-6 shadow">
        <div className="text-sm text-gray-400">估值与质量指标加载中...</div>
      </div>
    )
  }

  if (!data || !data.realtime || !data.realtime.price || !data.realtime.market_cap) {
    // 实时行情不可用（如东财接口被拒）时整个面板隐藏，避免渲染异常数据
    return null
  }

  // 双货币模型：reportCurrency 管财务数据，quoteCurrency 管价格/市值
  const reportCurrency = data.report_currency || data.currency || 'CNY'
  const quoteCurrency = data.quote_currency || 'CNY'
  const dualCurrency = reportCurrency !== quoteCurrency
  const rt = data.realtime

  // 毛估估用的市值：优先后端折算好的财报货币口径市值
  const marketCapForCalc = rt.market_cap_in_report_currency ?? rt.market_cap

  const valuationCards = [
    { label: `当前市值（${currencyName(quoteCurrency)}）`, value: fmtBigMoney(rt.market_cap, quoteCurrency) },
    { label: 'PE (TTM)', value: fmtNum(rt.pe_ttm, 2) },
    { label: 'PE (静)', value: fmtNum(rt.pe_static, 2) },
    { label: 'PE (动)', value: fmtNum(rt.pe_dynamic, 2) },
    { label: 'PB', value: fmtNum(rt.pb, 2) },
    { label: '股息率', value: rt.dividend_yield !== null ? formatPercent(rt.dividend_yield) : '-' },
  ]

  return (
    <>
      {/* 估值快照 */}
      <div className="mb-8 rounded-lg bg-white p-6 shadow">
        <h2 className="mb-1 text-xl font-bold">估值快照</h2>
        <p className="mb-4 text-xs text-gray-400">
          好公司还要有好价格（{dualCurrencyLabel(reportCurrency, quoteCurrency)}，实时行情）
        </p>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          {valuationCards.map((card) => (
            <div key={card.label} className="rounded-lg bg-gray-50 p-3">
              <div className="text-xs text-gray-500">{card.label}</div>
              <div className="mt-1 text-xl font-bold text-gray-900">{card.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 毛估估计算器 */}
      <div className="mb-8 rounded-lg bg-white p-6 shadow">
        <h2 className="mb-1 text-xl font-bold">毛估估：它值多少钱</h2>
        <p className="mb-4 text-xs text-gray-400">
          基于最新年度净利润 {fmtBigMoney(netProfit, reportCurrency)}
          {dualCurrency ? '（市值已按汇率折算到同币种后比较）' : ''} 拖动滑杆做粗略估值
        </p>
        <RoughValuation
          netProfit={netProfit}
          marketCap={marketCapForCalc}
          reportCurrency={reportCurrency}
          marketCapLabel={
            dualCurrency && rt.market_cap_in_report_currency
              ? `原始市值 ${fmtBigMoney(rt.market_cap, quoteCurrency)}，已折算`
              : ''
          }
        />
      </div>
    </>
  )
}
