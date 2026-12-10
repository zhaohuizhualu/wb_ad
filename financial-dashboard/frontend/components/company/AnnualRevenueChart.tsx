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
import { currencyAxisFormatter } from '@/lib/company-view'
import { formatCurrency } from '@/lib/format'

/** 年度营收/毛利/净利趋势。三条线同轴，量级可比。 */
export default function AnnualRevenueChart({
  metrics,
  currency,
}: {
  metrics: CoreMetric[]
  currency: string
}) {
  return (
    <div className="mb-8 rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-bold">营收、毛利润、净利润趋势（年度）</h2>
      <ZoomableChart
        data={metrics}
        xKey="year"
        height={400}
        render={({ data, handlers, selection }) => (
          <LineChart data={data} {...handlers}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="year" />
            <YAxis tickFormatter={currencyAxisFormatter} />
            <Tooltip formatter={(value) => formatCurrency(Number(value), currency)} />
            <Legend />
            <Line type="monotone" dataKey="revenue" name="营业收入" stroke="#ef4444" strokeWidth={2} />
            <Line type="monotone" dataKey="gross_profit" name="毛利润" stroke="#f59e0b" strokeWidth={2} />
            <Line type="monotone" dataKey="net_profit" name="净利润" stroke="#3b82f6" strokeWidth={2} />
            {selection}
          </LineChart>
        )}
      />
    </div>
  )
}
