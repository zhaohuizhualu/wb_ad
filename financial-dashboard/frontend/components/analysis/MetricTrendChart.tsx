'use client'

import {
  CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { chartRowsFromSeries, formatMetricValue } from '@/lib/analysis-view'
import type { MetricSeries } from '@/lib/api'

const LINE_COLORS = [
  '#2563eb', '#f59e0b', '#10b981', '#ef4444',
  '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16',
]

interface Props {
  series: MetricSeries[]
  unit: string
}

/** 某指标的历年趋势折线图：每家公司一条线，按年度对齐。 */
export default function MetricTrendChart({ series, unit }: Props) {
  const rows = chartRowsFromSeries(series)
  if (rows.length === 0 || series.length === 0) return null

  return (
    <div data-testid="metric-trend-chart" className="w-full overflow-x-auto">
      <div className="h-72 min-w-[520px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 4, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="year" minTickGap={20} />
            <YAxis
              width={76}
              tickFormatter={(value: number) =>
                unit === 'percent' ? `${value}%` : value.toLocaleString('zh-CN')
              }
            />
            <Tooltip
              formatter={(value, name) => {
                const num = Number(value)
                return Number.isFinite(num) ? formatMetricValue(num, unit) : '-'
              }}
            />
            <Legend />
            {series.map((item, index) => (
              <Line
                key={item.code}
                type="monotone"
                dataKey={item.code}
                name={item.name}
                stroke={LINE_COLORS[index % LINE_COLORS.length]}
                strokeWidth={2}
                dot={false}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
