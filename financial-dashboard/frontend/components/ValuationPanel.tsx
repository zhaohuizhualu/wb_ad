'use client'

import { useEffect, useState } from 'react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import CollapsibleSection from '@/components/CollapsibleSection'
import {
  getValuation,
  ValuationResponse,
  QualityMetric,
} from '@/lib/api'
import { formatCurrency, formatPercent, formatCurrencyName } from '@/lib/format'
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
  const quality = [...data.quality].sort((a, b) => a.year - b.year)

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

  const latestQ: QualityMetric | undefined = quality[quality.length - 1]

  const qualityCards = latestQ
    ? [
        { label: `ROE（${latestQ.year}）`, value: fmtNum(latestQ.roe, 1, '%') },
        { label: `ROIC（${latestQ.year}）`, value: fmtNum(latestQ.roic, 1, '%') },
        { label: `资产负债率（${latestQ.year}）`, value: fmtNum(latestQ.debt_asset_ratio, 1, '%') },
        { label: `净现比（${latestQ.year}）`, value: fmtNum(latestQ.net_cash_ratio, 2) },
      ]
    : []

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

      {/* 质量指标趋势 */}
      {quality.length > 0 && (
        <>
          <div className="mb-8 rounded-lg bg-white p-6 shadow">
            <h2 className="mb-1 text-xl font-bold">ROE / ROIC / 资产负债率（年度）</h2>
            <p className="mb-4 text-xs text-gray-400">巴菲特最看重的长期记录：连续高 ROE 是好生意的指纹</p>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={quality}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="year" />
                  <YAxis tickFormatter={(v) => v + '%'} />
                  <Tooltip formatter={(v) => (v === null ? '-' : Number(v).toFixed(1) + '%')} />
                  <Legend />
                  <Line type="monotone" dataKey="roe" name="ROE" stroke="#dc2626" strokeWidth={2} connectNulls />
                  <Line type="monotone" dataKey="roic" name="ROIC" stroke="#2563eb" strokeWidth={2} connectNulls />
                  <Line type="monotone" dataKey="debt_asset_ratio" name="资产负债率" stroke="#9ca3af" strokeWidth={1.5} strokeDasharray="5 3" connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {qualityCards.length > 0 && (
            <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
              {qualityCards.map((card) => (
                <div key={card.label} className="rounded-lg bg-white p-4 shadow">
                  <div className="text-sm text-gray-600">{card.label}</div>
                  <div className="mt-1 text-xl font-bold text-gray-900">{card.value}</div>
                </div>
              ))}
            </div>
          )}

          <CollapsibleSection
            title="质量指标与家底明细（近十年）"
            subtitle={`共 ${quality.length} 个年度 · ROE / ROIC / 负债率 / 净现比 / 货币资金 vs 有息负债`}
          >
            <div className="max-h-[26rem] overflow-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    {['年份', 'ROE', 'ROIC', '资产负债率', '净现比', '货币资金', '有息负债', '净现金', '经营现金流'].map((h) => (
                      <th key={h} className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {[...quality].reverse().map((q) => {
                    const netCash =
                      q.cash !== null && q.interest_debt !== null
                        ? q.cash - q.interest_debt
                        : null
                    return (
                      <tr key={q.year} className="hover:bg-gray-50">
                        <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-gray-900">{q.year}</td>
                        <td className="px-4 py-3 text-right text-sm text-gray-900">{fmtNum(q.roe, 1, '%')}</td>
                        <td className="px-4 py-3 text-right text-sm text-gray-900">{fmtNum(q.roic, 1, '%')}</td>
                        <td className="px-4 py-3 text-right text-sm text-gray-900">{fmtNum(q.debt_asset_ratio, 1, '%')}</td>
                        <td className={`px-4 py-3 text-right text-sm font-medium ${q.net_cash_ratio !== null && q.net_cash_ratio < 0.8 ? 'text-amber-600' : 'text-gray-900'}`}>
                          {fmtNum(q.net_cash_ratio, 2)}
                        </td>
                        <td className="px-4 py-3 text-right text-sm text-gray-900">{fmtBigMoney(q.cash, reportCurrency)}</td>
                        <td className="px-4 py-3 text-right text-sm text-gray-900">{fmtBigMoney(q.interest_debt, reportCurrency)}</td>
                        <td className={`px-4 py-3 text-right text-sm font-medium ${netCash !== null ? (netCash >= 0 ? 'text-green-700' : 'text-red-700') : 'text-gray-400'}`}>
                          {fmtBigMoney(netCash, reportCurrency)}
                        </td>
                        <td className="px-4 py-3 text-right text-sm text-gray-900">{fmtBigMoney(q.operating_cash, reportCurrency)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </CollapsibleSection>
        </>
      )}
    </>
  )
}
