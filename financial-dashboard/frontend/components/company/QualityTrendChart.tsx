'use client'

import { useMemo, useState } from 'react'
import {
  CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis,
} from 'recharts'
import PeriodToggle from '@/components/company/PeriodToggle'
import ZoomableChart from '@/components/ZoomableChart'
import type { CompanyMetricItem, MetricPoint } from '@/lib/api/analysis'
import { formatPercent } from '@/lib/format'
import {
  periodAvailability, periodButtonLabel, periodRangeText, type Period,
} from '@/lib/period-view'

const KEYS = ['roe', 'roic', 'debt_asset_ratio'] as const

interface Row {
  label: string
  year: number
  roe?: number | null
  roic?: number | null
  debt_asset_ratio?: number | null
}

/** 把三条指标序列按横轴标签对齐。 */
function buildRows(items: CompanyMetricItem[]): Row[] {
  const byLabel = new Map<string, Row>()
  for (const key of KEYS) {
    const metric = items.find((item) => item.key === key)
    for (const point of metric?.points || []) {
      const label = String(point.label ?? point.year)
      const row = byLabel.get(label) || { label, year: point.year }
      row[key] = point.value
      byLabel.set(label, row)
    }
  }
  return Array.from(byLabel.values()).sort((a, b) => a.label.localeCompare(b.label))
}

/** ROE / ROIC / 资产负债率趋势，支持年度与季度/半年度切换。 */
export default function QualityTrendChart({
  annual,
  quarterly,
}: {
  annual: CompanyMetricItem[]
  quarterly: CompanyMetricItem[]
}) {
  const [period, setPeriod] = useState<Period>('annual')
  const annualRows = useMemo(() => buildRows(annual), [annual])
  const quarterlyRows = useMemo(() => buildRows(quarterly), [quarterly])
  const quarterlyPoints: MetricPoint[] = useMemo(
    () => quarterlyRows.flatMap((row) =>
      KEYS.filter((key) => row[key] !== null && row[key] !== undefined)
        .map((key) => ({ label: row.label, year: row.year, value: Number(row[key]) }))
    ),
    [quarterlyRows]
  )
  const availability = periodAvailability(quarterlyPoints, '暂无季度质量指标数据，仅支持年度查看')
  const useQuarter = period === 'quarterly' && availability.available
  const rows = useQuarter ? quarterlyRows : annualRows
  const xKey = useQuarter ? 'label' : 'year'
  const effectivePeriod: Period = useQuarter ? 'quarterly' : 'annual'

  if (annualRows.length === 0) return null

  const hasRoic = rows.some((row) => row.roic !== null && row.roic !== undefined)
  const hasDebt = rows.some((row) => row.debt_asset_ratio !== null && row.debt_asset_ratio !== undefined)

  return (
    <div data-testid="quality-trend-chart" className="mb-8 rounded-lg bg-white p-6 shadow">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">ROE / ROIC / 资产负债率</h2>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-400">
            {periodRangeText(
              rows.map((row) => ({ label: row.label, year: row.year, value: 0 })),
              effectivePeriod
            )}
          </span>
          <PeriodToggle
            value={effectivePeriod}
            onChange={setPeriod}
            availability={availability}
            periodLabel={periodButtonLabel(
              quarterly.some((item) => item.period_type === 'half_year')
                ? [{ period_type: 'half_year' }]
                : []
            )}
            testId="quality-period-toggle"
          />
        </div>
      </div>
      <p className="mb-4 text-xs text-gray-400">巴菲特最看重的长期记录：连续高 ROE 是好生意的指纹</p>
      <ZoomableChart
        data={rows}
        xKey={xKey}
        height={300}
        render={({ data, handlers, selection }) => (
          <LineChart data={data} {...handlers}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={xKey} />
            <YAxis tickFormatter={(value) => `${value}%`} />
            <Tooltip formatter={(value) => (value === null ? '-' : formatPercent(Number(value)))} />
            <Legend />
            <Line type="monotone" dataKey="roe" name="ROE" stroke="#dc2626" strokeWidth={2} connectNulls />
            {hasRoic && (
              <Line type="monotone" dataKey="roic" name="ROIC" stroke="#2563eb" strokeWidth={2} connectNulls />
            )}
            {hasDebt && (
              <Line type="monotone" dataKey="debt_asset_ratio" name="资产负债率" stroke="#9ca3af" strokeWidth={1.5} strokeDasharray="5 3" connectNulls />
            )}
            {selection}
          </LineChart>
        )}
      />
    </div>
  )
}
