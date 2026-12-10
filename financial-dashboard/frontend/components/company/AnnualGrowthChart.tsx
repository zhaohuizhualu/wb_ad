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
import { formatGrowth } from '@/lib/format'

/**
 * 年度同比增速趋势。
 *
 * 由调用方决定是否渲染：只有存在任一非空同比时才显示，
 * 否则整块空图会占位。判断逻辑留在页面（见 hasAnyYoy）。
 */
export default function AnnualGrowthChart({ metrics }: { metrics: CoreMetric[] }) {
  return (
    <div className="mb-8 rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-bold">同比增速趋势（年度）</h2>
      <ZoomableChart
        data={metrics}
        xKey="year"
        height={300}
        render={({ data, handlers, selection }) => (
          <LineChart data={data} {...handlers}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="year" />
            <YAxis tickFormatter={(value) => value + '%'} />
            <Tooltip formatter={(value) => formatGrowth(Number(value))} />
            <Legend />
            <Line type="monotone" dataKey="revenue_yoy" name="营收同比" stroke="#ef4444" strokeWidth={2} />
            <Line type="monotone" dataKey="net_profit_yoy" name="净利润同比" stroke="#3b82f6" strokeWidth={2} />
            {selection}
          </LineChart>
        )}
      />
    </div>
  )
}
