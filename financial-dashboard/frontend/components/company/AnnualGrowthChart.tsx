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
import { formatGrowth } from '@/lib/format'
import { coreQuarterlyAvailability, periodButtonLabel, type Period } from '@/lib/period-view'

/**
 * 同比增速趋势，支持年度/季度切换。
 *
 * 由调用方决定是否渲染：只有存在任一非空同比时才显示，
 * 否则整块空图会占位。判断逻辑留在页面（见 hasAnyYoy）。
 */
export default function AnnualGrowthChart({
  metrics,
  quarterly = [],
}: {
  metrics: CoreMetric[]
  quarterly?: QuarterlyMetric[]
}) {
  const [period, setPeriod] = useState<Period>('annual')
  const availability = coreQuarterlyAvailability(
    quarterly, ['revenue_yoy', 'net_profit_yoy'], '暂无季度同比数据，无法切换到季度视图'
  )
  const useQuarter = period === 'quarterly' && availability.available
  const data = useQuarter ? quarterly : metrics
  const xKey = useQuarter ? 'label' : 'year'

  return (
    <div className="mb-8 rounded-lg bg-white p-6 shadow">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">同比增速趋势</h2>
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
