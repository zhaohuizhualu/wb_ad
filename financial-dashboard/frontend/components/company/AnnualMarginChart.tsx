'use client'

import { useState } from 'react'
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
import PeriodToggle from '@/components/company/PeriodToggle'
import type { CoreMetric, QuarterlyMetric } from '@/lib/api'
import { formatPercent } from '@/lib/format'
import { coreQuarterlyAvailability, periodButtonLabel, type Period } from '@/lib/period-view'

/** 毛利率/净利率趋势。Y 轴固定加 % 后缀，支持年度/季度切换。 */
export default function AnnualMarginChart({
  metrics,
  quarterly = [],
}: {
  metrics: CoreMetric[]
  quarterly?: QuarterlyMetric[]
}) {
  const [period, setPeriod] = useState<Period>('annual')
  const availability = coreQuarterlyAvailability(
    quarterly, ['gross_margin', 'net_margin'], '暂无季度财务数据，无法切换到季度视图'
  )
  const useQuarter = period === 'quarterly' && availability.available
  const data = useQuarter ? quarterly : metrics
  const xKey = useQuarter ? 'label' : 'year'

  return (
    <div className="mb-8 rounded-lg bg-white p-6 shadow">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">毛利率、净利率趋势</h2>
        <PeriodToggle
          value={useQuarter ? 'quarterly' : 'annual'}
          onChange={setPeriod}
          availability={availability}
          periodLabel={periodButtonLabel(quarterly)}
        />
      </div>
      <ZoomableChart
        data={data}
        xKey={xKey}
        height={300}
        render={({ data: visible, handlers, selection }) => (
          <LineChart data={visible} {...handlers}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={xKey} />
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
