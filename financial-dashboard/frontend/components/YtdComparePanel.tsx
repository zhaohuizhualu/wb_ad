'use client'

import { useEffect, useState } from 'react'
import { getYtdCompare, getLookThrough, YtdCompareResponse, LookThroughResponse } from '@/lib/api'

function fmtPct(v: number | null | undefined): string {
  if (v === null || v === undefined) return '-'
  return (v >= 0 ? '+' : '') + v.toFixed(2) + '%'
}

function pctColor(v: number | null | undefined): string {
  if (v === null || v === undefined) return 'text-gray-400'
  return v >= 0 ? 'text-red-600' : 'text-green-600'
}

function fmtMoney(v: number | null | undefined): string {
  if (v === null || v === undefined) return '-'
  if (Math.abs(v) >= 1e8) return (v / 1e8).toFixed(2) + '亿'
  if (Math.abs(v) >= 1e4) return (v / 1e4).toFixed(1) + '万'
  return v.toFixed(2)
}

export default function YtdComparePanel() {
  const [ytd, setYtd] = useState<YtdCompareResponse | null>(null)
  const [lt, setLt] = useState<LookThroughResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [ltLoading, setLtLoading] = useState(false)
  const [tab, setTab] = useState<'compare' | 'lookthrough'>('compare')

  useEffect(() => {
    let active = true
    setLoading(true)
    getYtdCompare()
      .catch(() => null)
      .then((y) => {
        if (!active) return
        setYtd(y)
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  // 透视盈余涉及实时估值抓取，切到对应 Tab 时再懒加载
  useEffect(() => {
    if (tab !== 'lookthrough' || lt !== null) return
    let active = true
    setLtLoading(true)
    getLookThrough()
      .catch(() => null)
      .then((l) => {
        if (!active) return
        setLt(l)
        setLtLoading(false)
      })
    return () => {
      active = false
    }
  }, [tab, lt])

  if (loading) {
    return (
      <div className="mb-8 rounded-lg bg-white p-6 shadow">
        <div className="text-sm text-gray-400">收益率对比加载中...</div>
      </div>
    )
  }

  return (
    <div className="mb-8 rounded-lg bg-white p-6 shadow">
      {/* Tab 切换 */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex gap-1 rounded-lg bg-gray-100 p-1">
          <button
            onClick={() => setTab('compare')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium ${tab === 'compare' ? 'bg-white text-gray-900 shadow' : 'text-gray-500 hover:text-gray-700'}`}
          >
            年度收益率对比
          </button>
          <button
            onClick={() => setTab('lookthrough')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium ${tab === 'lookthrough' ? 'bg-white text-gray-900 shadow' : 'text-gray-500 hover:text-gray-700'}`}
          >
            透视盈余
          </button>
        </div>
        {ytd && <span className="text-xs text-gray-400">数据截至 {ytd.generated_at}</span>}
      </div>

      {tab === 'compare' && ytd && (
        <>
          {/* 总览卡片 */}
          <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-lg border-2 border-blue-200 bg-blue-50 p-4">
              <div className="text-sm text-gray-600">我的持仓（{ytd.year} YTD）</div>
              <div className={`mt-1 text-2xl font-bold ${pctColor(ytd.portfolio_ytd)}`}>
                {fmtPct(ytd.portfolio_ytd)}
              </div>
            </div>
            {Object.entries(ytd.indexes).map(([name, v]) => (
              <div key={name} className="rounded-lg bg-gray-50 p-4">
                <div className="text-sm text-gray-600">{name}（YTD）</div>
                <div className={`mt-1 text-2xl font-bold ${pctColor(v)}`}>{fmtPct(v)}</div>
              </div>
            ))}
          </div>

          {/* 明细表 */}
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  {['标的', '年初价', '现价', 'YTD 收益率', '市值（人民币）'].map((h) => (
                    <th key={h} className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {ytd.details.map((d) => (
                  <tr key={d.code} className="hover:bg-gray-50">
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-gray-900">
                      {d.name} <span className="ml-1 text-xs text-gray-400">{d.code}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-700">{d.base_price ?? '-'}</td>
                    <td className="px-4 py-3 text-gray-700">{d.current_price ?? '-'}</td>
                    <td className={`px-4 py-3 font-semibold ${pctColor(d.ytd)}`}>{fmtPct(d.ytd)}</td>
                    <td className="px-4 py-3 text-gray-700">{fmtMoney(d.market_value_cny)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-gray-400">
            年初基准 = 上一年最后一个交易日收盘价；持仓 YTD 按当前市值加权。跑不赢指数就要反思，这是机会成本。
          </p>
        </>
      )}

      {tab === 'lookthrough' && ltLoading && (
        <div className="py-8 text-center text-sm text-gray-400">透视盈余加载中...</div>
      )}

      {tab === 'lookthrough' && !ltLoading && lt && (
        <>
          <p className="mb-4 text-xs text-gray-500">
            经营者视角：按持股比例，这些公司的净利润里有多少归属你（巴菲特的「透视盈余」）。
            重点关注 EPS 增速与股价涨幅的对照——净利润在涨而股价在跌，往往是机会而非风险。
          </p>
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  {['标的', '持股占比', '最新年度', '净利润', '归属我的净利润', '净利同比', '股价 YTD', 'PE(TTM)'].map((h) => (
                    <th key={h} className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {lt.items.map((it) => (
                  <tr key={it.code} className="hover:bg-gray-50">
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-gray-900">
                      {it.name} <span className="ml-1 text-xs text-gray-400">{it.code}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {it.ownership_pct !== null ? it.ownership_pct.toFixed(6) + '%' : '-'}
                    </td>
                    <td className="px-4 py-3 text-gray-700">{it.latest_year ?? '-'}</td>
                    <td className="px-4 py-3 text-gray-700">
                      {fmtMoney(it.net_profit)}
                      {it.net_profit !== null && it.net_profit !== undefined && (
                        <span className="ml-1 text-xs text-gray-400">{it.currency === 'USD' ? '美元' : it.currency === 'HKD' ? '港元' : '元'}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-gray-900">
                      {it.my_profit !== null ? fmtMoney(it.my_profit) : '-'}
                      <span className="ml-1 text-xs text-gray-400">{it.currency === 'USD' ? '美元' : it.currency === 'HKD' ? '港元' : '元'}</span>
                    </td>
                    <td className={`px-4 py-3 font-medium ${pctColor(it.net_profit_yoy)}`}>
                      {it.net_profit_yoy !== null && it.net_profit_yoy !== undefined ? fmtPct(it.net_profit_yoy) : '-'}
                    </td>
                    <td className={`px-4 py-3 font-medium ${pctColor(it.price_ytd)}`}>{fmtPct(it.price_ytd)}</td>
                    <td className="px-4 py-3 text-gray-700">{it.pe_ttm?.toFixed(1) ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-gray-400">
            持股占比 = 我的持股数 / 总股本（总股本由市值/最新价推算）；归属我的净利润 = 最新年度净利润 × 持股占比。
          </p>
        </>
      )}

      {tab === 'lookthrough' && lt && lt.items.length === 0 && (
        <p className="py-8 text-center text-sm text-gray-400">
          暂无透视盈余数据（持仓的公司需要有年度财务数据）
        </p>
      )}
    </div>
  )
}
