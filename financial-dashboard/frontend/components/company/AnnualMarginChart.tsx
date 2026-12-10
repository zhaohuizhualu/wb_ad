'use client'

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ZoomableChart from '@/components/ZoomableChart'
import type { CoreMetric } from '@/lib/api'
import { formatPercent } from '@/lib/format'

/** 年度毛利率/净利率趋势。Y 轴固定加 % 后缀。 */
export default function AnnualMarginChart({ metrics }: { metrics: CoreMetric[] }) {
  return (
    <div className="mb-8 rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-bold">毛利率、净利率趋势（年度）</h2>
      <ZoomableChart
        data={metrics}
        xKey="year"
        height={300}
        render={({ data, handlers, selection }) => (
          <LineChart data={data} {...handlers}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="year" />
            <YAxis tickFormatter={(value) => value + '%'} />
            <Tooltip formatter={(value) => formatPercent(Number(value))} />
            <Legend />
            <Line type="monotone" dataKey="gross_margin" name="毛利率" stroke="#ef4444" strokeWidth={2} />
            <Line type="monotone" dataKey="net_margin" name="净利率" stroke="#3b82f6" strokeWidth={2} />
            {selection}
          </LineChart>
        )}
      />
    </div>
  )
}
