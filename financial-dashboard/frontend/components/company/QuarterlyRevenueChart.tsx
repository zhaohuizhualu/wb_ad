'use client'

import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ZoomableChart from '@/components/ZoomableChart'
import SeriesLegend from '@/components/company/SeriesLegend'
import type { QuarterlyMetric } from '@/lib/api'
import { currencyAxisFormatter } from '@/lib/company-view'
import { SERIES_ITEMS, selectAll, toggleSeries } from '@/lib/chart-series'
import { formatCurrency } from '@/lib/format'

/** 季度/半年度营收、毛利、净利柱状图。可点选只看部分指标。 */
export default function QuarterlyRevenueChart({
  quarterly,
  currency,
  periodLabel,
}: {
  quarterly: QuarterlyMetric[]
  currency: string
  periodLabel: string
}) {
  const [selected, setSelected] = useState<string[]>(() => selectAll(SERIES_ITEMS.map((i) => i.key)))
  const keys = SERIES_ITEMS.map((item) => item.key)

  return (
    <div className="mb-8 rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-bold">
        {periodLabel}营收、毛利润、净利润趋势
      </h2>
      <SeriesLegend
        items={SERIES_ITEMS}
        allKeys={keys}
        selected={selected}
        onToggle={(key) => setSelected((prev) => toggleSeries(prev, key, keys))}
        onReset={() => setSelected(selectAll(keys))}
      />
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
            <Bar dataKey="revenue" name="营业收入" fill="#ef4444" hide={!selected.includes('revenue')} />
            <Bar dataKey="gross_profit" name="毛利润" fill="#f59e0b" hide={!selected.includes('gross_profit')} />
            <Bar dataKey="net_profit" name="净利润" fill="#3b82f6" hide={!selected.includes('net_profit')} />
            {selection}
          </BarChart>
        )}
      />
    </div>
  )
}
