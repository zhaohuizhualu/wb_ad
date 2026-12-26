'use client'

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ZoomableChart from '@/components/ZoomableChart'
import type { BuffettMarket } from '@/lib/api'
import {
  buffettZone,
  formatRatio,
  formatTrillions,
  marketYearRange,
  zoneBadgeClass,
} from '@/lib/macro-view'

/**
 * 单一市场的巴菲特指数图：市值与 GDP 双柱 + 二者比例折线。
 *
 * 左右双 Y 轴，左轴为现价美元金额（万亿），右轴为市值/GDP 百分比。
 * 虚线 100% 为「市值等于一年 GDP」的直观参照线。
 */
export default function BuffettChart({ market }: { market: BuffettMarket }) {
  const latest = market.latest
  const zone = buffettZone(latest?.ratio ?? null)

  return (
    <section className="mb-6 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900 sm:text-xl">
            {market.label} · 巴菲特指数
          </h2>
          <p className="mt-1 text-xs text-gray-500">{market.desc}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${zoneBadgeClass(zone.tone)}`}>
          {zone.label}
        </span>
      </div>

      {latest && (
        <div className="mb-5 grid grid-cols-2 gap-3 rounded-xl bg-blue-50 p-4 sm:grid-cols-4">
          <div>
            <div className="text-xs text-gray-500">最新年份</div>
            <div className="mt-1 text-base font-bold text-gray-900">{latest.year}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">总市值</div>
            <div className="mt-1 text-base font-bold text-blue-700">
              {formatTrillions(latest.market_cap)}
            </div>
          </div>
          <div>
            <div className="text-xs text-gray-500">GDP</div>
            <div className="mt-1 text-base font-bold text-gray-900">
              {formatTrillions(latest.gdp)}
            </div>
          </div>
          <div>
            <div className="text-xs text-gray-500">市值 / GDP</div>
            <div className="mt-1 text-base font-bold text-blue-700">
              {formatRatio(latest.ratio)}
            </div>
          </div>
        </div>
      )}

      <ZoomableChart
        data={market.points}
        xKey="year"
        height={320}
        render={({ data: viewData, handlers, selection }) => (
          <ComposedChart data={viewData} {...handlers}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="year" minTickGap={24} />
            <YAxis
              yAxisId="amount"
              tickFormatter={(value) => `${(value / 1e12).toFixed(0)}万亿`}
              width={62}
            />
            <YAxis
              yAxisId="ratio"
              orientation="right"
              tickFormatter={(value) => `${value}%`}
              width={52}
            />
            <Tooltip
              formatter={(value, name) => {
                if (value === null || value === undefined) return '—'
                const num = Number(value)
                if (name === '总市值' || name === 'GDP') return formatTrillions(num)
                return `${num.toFixed(2)}%`
              }}
            />
            <Legend />
            <Bar yAxisId="amount" dataKey="market_cap" name="总市值" fill="#2563eb" />
            <Bar yAxisId="amount" dataKey="gdp" name="GDP" fill="#93c5fd" />
            <Line
              yAxisId="ratio"
              type="monotone"
              dataKey="ratio"
              name="市值/GDP（巴菲特指数）"
              stroke="#f59e0b"
              strokeWidth={2}
              dot={false}
              connectNulls
            />
            <ReferenceLine
              yAxisId="ratio"
              y={100}
              stroke="#94a3b8"
              strokeDasharray="4 4"
            />
            {selection}
          </ComposedChart>
        )}
      />
      <p className="mt-2 text-xs text-gray-400">
        年度数据 {marketYearRange(market.points)} · 现价美元口径 · 柱：总市值与 GDP（左轴），线：市值/GDP 比例（右轴）
      </p>
    </section>
  )
}
