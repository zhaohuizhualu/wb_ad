'use client'

import { useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import ZoomableChart from '@/components/ZoomableChart'
import PeriodToggle from '@/components/company/PeriodToggle'
import SeriesLegend from '@/components/company/SeriesLegend'
import type { CoreMetric, QuarterlyMetric } from '@/lib/api'
import { currencyAxisFormatter } from '@/lib/company-view'
import { SERIES_ITEMS, selectAll, toggleSeries } from '@/lib/chart-series'
import { coreQuarterlyAvailability, periodButtonLabel, type Period } from '@/lib/period-view'
import { formatCurrency } from '@/lib/format'

/** 营收/毛利/净利趋势。三条线同轴，量级可比，可点选只看部分指标，支持年度/季度切换。 */
export default function AnnualRevenueChart({
  metrics,
  quarterly = [],
  currency,
}: {
  metrics: CoreMetric[]
  quarterly?: QuarterlyMetric[]
  currency: string
}) {
  const [selected, setSelected] = useState<string[]>(() => selectAll(SERIES_ITEMS.map((i) => i.key)))
  const [period, setPeriod] = useState<Period>('annual')
  const keys = SERIES_ITEMS.map((item) => item.key)
  const availability = coreQuarterlyAvailability(
    quarterly, keys, '暂无季度财务数据，无法切换到季度视图'
  )
  const useQuarter = period === 'quarterly' && availability.available
  const data = useQuarter ? quarterly : metrics
  const xKey = useQuarter ? 'label' : 'year'

  return (
    <div className="mb-8 rounded-lg bg-white p-6 shadow">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">营收、毛利润、净利润趋势</h2>
        <PeriodToggle
          value={useQuarter ? 'quarterly' : 'annual'}
          onChange={setPeriod}
          availability={availability}
          periodLabel={periodButtonLabel(quarterly)}
        />
      </div>
      <SeriesLegend
        items={SERIES_ITEMS}
        allKeys={keys}
        selected={selected}
        onToggle={(key) => setSelected((prev) => toggleSeries(prev, key, keys))}
        onReset={() => setSelected(selectAll(keys))}
      />
      <ZoomableChart
        data={data}
        xKey={xKey}
        height={400}
        render={({ data: visible, handlers, selection }) => (
          <LineChart data={visible} {...handlers}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={xKey} />
            <YAxis tickFormatter={currencyAxisFormatter} />
            <Tooltip formatter={(value) => formatCurrency(Number(value), currency)} />
            <Line type="monotone" dataKey="revenue" name="营业收入" stroke="#ef4444" strokeWidth={2} hide={!selected.includes('revenue')} />
            <Line type="monotone" dataKey="gross_profit" name="毛利润" stroke="#f59e0b" strokeWidth={2} hide={!selected.includes('gross_profit')} />
            <Line type="monotone" dataKey="net_profit" name="净利润" stroke="#3b82f6" strokeWidth={2} hide={!selected.includes('net_profit')} />
            {selection}
          </LineChart>
        )}
      />
    </div>
  )
}
