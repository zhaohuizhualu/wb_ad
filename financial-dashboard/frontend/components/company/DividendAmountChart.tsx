'use client'

import {
  Bar,
  BarChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ZoomableChart from '@/components/ZoomableChart'
import type { DividendYearPoint } from '@/lib/api'

/**
 * 历年分红总额柱状图（单位：亿元，口径见 ADR 0010）。
 *
 * 总额 = 当年每股分红 × 该年总股本，只计已实施分配，缺失年份记 0。
 * 与股息率图共用同一份年度序列，但两个口径彼此独立。
 */
export default function DividendAmountChart({ data }: { data: DividendYearPoint[] }) {
  return (
    <div className="mb-8 rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-bold">历年分红总额</h2>
      <ZoomableChart
        data={data}
        xKey="year"
        height={300}
        render={({ data: viewData, handlers, selection }) => (
          <BarChart data={viewData} {...handlers}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="year" />
            <YAxis tickFormatter={(value) => value + '亿'} />
            <Tooltip
              formatter={(value) =>
                value === null || value === undefined
                  ? '—'
                  : Number(value).toFixed(2) + ' 亿元'
              }
            />
            <Bar dataKey="total_amount" name="分红总额" fill="#3b82f6" />
            {selection}
          </BarChart>
        )}
      />
      <p className="mt-2 text-xs text-gray-400">
        分红总额 = 当年每股分红 × 当年总股本（只计已实施分配）；缺失年份记为 0。
      </p>
    </div>
  )
}
