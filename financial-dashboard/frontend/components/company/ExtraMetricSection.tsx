'use client'

import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts'
import PeriodToggle from '@/components/company/PeriodToggle'
import ZoomableChart from '@/components/ZoomableChart'
import type { CompanyMetricItem } from '@/lib/api/analysis'
import { formatMetricValue } from '@/lib/analysis-view'
import {
  periodAvailability,
  periodButtonLabel,
  periodRangeText,
  resolvePeriodView,
  type Period,
} from '@/lib/period-view'

interface ExtraMetricSectionProps {
  annual: CompanyMetricItem[]
  quarterly: CompanyMetricItem[]
  currency?: string
  loading?: boolean
}

/** 按单位给出简洁的 Y 轴刻度。 */
function axisFormatter(unit: string, _currency: string) {
  if (unit === 'currency') {
    return (value: number) => {
      const abs = Math.abs(value)
      if (abs >= 1e8) return (value < 0 ? '-' : '') + (abs / 1e8).toFixed(0) + '亿'
      if (abs >= 1e4) return (value < 0 ? '-' : '') + (abs / 1e4).toFixed(0) + '万'
      return String(value)
    }
  }
  if (unit === 'percent') return (value: number) => `${Number(value.toFixed(2))}%`
  if (unit === '天') return (value: number) => `${Math.round(value)}天`
  return (value: number) => String(Number(value.toFixed(2)))
}

/**
 * 其他指标趋势：从全站指标库挑选指标查看该公司走势。
 * 年度与季度切换由真实数据驱动——季度有数据时可切、无数据时禁用并说明原因。
 */
export default function ExtraMetricSection({
  annual,
  quarterly,
  currency = 'CNY',
  loading = false,
}: ExtraMetricSectionProps) {
  const [selectedKey, setSelectedKey] = useState('')
  const [period, setPeriod] = useState<Period>('annual')

  const annualMetric = useMemo(
    () => annual.find((item) => item.key === selectedKey) || null,
    [annual, selectedKey]
  )
  const quarterlyMetric = useMemo(
    () => quarterly.find((item) => item.key === selectedKey) || null,
    [quarterly, selectedKey]
  )
  const view = resolvePeriodView(
    annualMetric?.points || [],
    quarterlyMetric?.points || [],
    period
  )
  const availability = periodAvailability(
    quarterlyMetric?.points || [],
    '该指标暂无季度数据，仅支持年度查看'
  )

  return (
    <section data-testid="extra-metric-section" className="mb-8 rounded-lg bg-white p-6 shadow">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-900 sm:text-xl">其他指标趋势</h2>
          <p className="mt-1 text-xs text-gray-500 sm:text-sm">
            从「全站财务分析 · 指标库」中选择关心的指标，查看该公司历年走势（数据起始年份以实际披露为准）
          </p>
        </div>
        <select
          aria-label="选择其他指标"
          data-testid="extra-metric-select"
          value={selectedKey}
          disabled={loading || annual.length === 0}
          onChange={(event) => {
            setSelectedKey(event.target.value)
            setPeriod('annual')
          }}
          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 sm:w-72"
        >
          <option value="">
            {loading ? '指标加载中...' : annual.length === 0 ? '暂无可选指标' : '选择要查看的指标…'}
          </option>
          {annual.map((metric) => (
            <option key={metric.key} value={metric.key}>
              {metric.label}（{metric.category}）
            </option>
          ))}
        </select>
      </div>

      {annualMetric && (
        <div className="mt-6" data-testid="extra-metric-chart">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xl font-bold">{annualMetric.label}趋势</h3>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-gray-400">
                {periodRangeText(view.points, view.effectivePeriod)}
              </span>
              <PeriodToggle
                value={view.effectivePeriod}
                onChange={setPeriod}
                availability={availability}
                periodLabel={periodButtonLabel(
                  quarterlyMetric?.period_type
                    ? [{ period_type: quarterlyMetric.period_type }]
                    : []
                )}
                testId="extra-metric-period-toggle"
              />
            </div>
          </div>
          <p className="mb-4 text-xs text-gray-400">
            {annualMetric.category}
            {annualMetric.formula ? ` · 口径：${annualMetric.formula}` : ''}
          </p>
          <ZoomableChart
            data={view.points}
            xKey={view.xKey}
            height={320}
            render={({ data, handlers, selection }) => (
              <LineChart data={data} {...handlers}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey={view.xKey} />
                <YAxis tickFormatter={axisFormatter(annualMetric.unit, currency)} />
                <Tooltip
                  formatter={(value) => formatMetricValue(Number(value), annualMetric.unit, currency)}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  name={annualMetric.label}
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  connectNulls
                  dot={{ r: 3 }}
                />
                {selection}
              </LineChart>
            )}
          />
        </div>
      )}
    </section>
  )
}
