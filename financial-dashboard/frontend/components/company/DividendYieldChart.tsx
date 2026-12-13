'use client'

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ZoomableChart from '@/components/ZoomableChart'
import type { DividendYearPoint } from '@/lib/api'

/**
 * 历年股息率柱状图。
 *
 * 分母缺失（yield_pct=null）的年份不画柱——柱状图对 null 会自动跳过，
 * 不能当 0 画，否则会把「算不出」误显示成「没分红」。
 * 配色沿用财务红涨绿跌以外的中性色，不与涨跌语义冲突。
 */
export default function DividendYieldChart({ data }: { data: DividendYearPoint[] }) {
  return (
    <div className="mb-8 rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-bold">历年股息率</h2>
      <ZoomableChart
        data={data}
        xKey="year"
        height={300}
        render={({ data: viewData, handlers, selection }) => (
          <BarChart data={viewData} {...handlers}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="year" />
            <YAxis tickFormatter={(value) => value + '%'} />
            <Tooltip
              formatter={(value) =>
                value === null || value === undefined ? '—' : Number(value).toFixed(2) + '%'
              }
            />
            <Bar dataKey="yield_pct" name="股息率" fill="#8b5cf6">
              {viewData.map((entry) => (
                <Cell key={entry.year} fill={entry.yield_pct === null ? '#e5e7eb' : '#8b5cf6'} />
              ))}
            </Bar>
            {selection}
          </BarChart>
        )}
      />
      <p className="mt-2 text-xs text-gray-400">
        股息率 = 当年每股分红 ÷ 当年年末收盘价；缺失年份记为 0。
      </p>
    </div>
  )
}
