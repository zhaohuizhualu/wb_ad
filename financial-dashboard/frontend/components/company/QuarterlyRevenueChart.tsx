'use client'

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ZoomableChart from '@/components/ZoomableChart'
import type { QuarterlyMetric } from '@/lib/api'
import { currencyAxisFormatter } from '@/lib/company-view'
import { formatCurrency } from '@/lib/format'

/** 季度/半年度营收、毛利、净利柱状图。用柱而非线，强调逐期可比。 */
export default function QuarterlyRevenueChart({
  quarterly,
  currency,
  periodLabel,
}: {
  quarterly: QuarterlyMetric[]
  currency: string
  periodLabel: string
}) {
  return (
    <div className="mb-8 rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-bold">
        {periodLabel}营收、毛利润、净利润趋势
      </h2>
      <ZoomableChart
        data={quarterly}
        xKey="label"
        height={400}
        render={({ data, handlers, selection }) => (
          <BarChart data={data} {...handlers}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="label" />
            <YAxis tickFormatter={currencyAxisFormatter} />
            <Tooltip formatter={(value) => formatCurrency(Number(value), currency)} />
            <Legend />
            <Bar dataKey="revenue" name="营业收入" fill="#ef4444" />
            <Bar dataKey="gross_profit" name="毛利润" fill="#f59e0b" />
            <Bar dataKey="net_profit" name="净利润" fill="#3b82f6" />
            {selection}
          </BarChart>
        )}
      />
    </div>
  )
}
