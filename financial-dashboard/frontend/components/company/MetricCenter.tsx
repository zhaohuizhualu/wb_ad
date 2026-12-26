'use client'

import type { MetricDefinition } from '@/lib/api'
import { availableMetricOptions, metricLabel } from '@/lib/metric-center'

interface MetricCenterProps {
  defaultCount: number
  optionalMetrics: MetricDefinition[]
  selected: string[]
  loading: boolean
  saving: boolean
  error: string
  onSelect: (key: string) => void
  onRemove: (key: string) => void
}

/**
 * 指标中心的扩展指标入口：标配固定展示，扩展指标按公司从下拉菜单加载。
 * 使用原生 select，手机端直接唤起系统选择器，操作成本最低。
 */
export default function MetricCenter({
  defaultCount,
  optionalMetrics,
  selected,
  loading,
  saving,
  error,
  onSelect,
  onRemove,
}: MetricCenterProps) {
  const choices = availableMetricOptions(optionalMetrics, selected)
  const disabled = loading || saving

  let placeholder = '选择要加载的指标…'
  if (loading) placeholder = '加载中...'
  else if (choices.length === 0) placeholder = '暂无可加载指标'

  return (
    <section className="mb-8 rounded-lg bg-white p-4 shadow sm:p-6" data-testid="metric-center">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-900 sm:text-xl">扩展指标</h2>
          <p className="mt-1 text-xs text-gray-500 sm:text-sm">
            {defaultCount > 0
              ? `标配 ${defaultCount} 项指标固定展示，其余指标可按公司单独加载。`
              : '核心指标固定展示，其余指标可按公司单独加载。'}
          </p>
        </div>
        <select
          aria-label="加载扩展指标"
          value=""
          disabled={disabled || choices.length === 0}
          onChange={(event) => {
            const key = event.target.value
            if (key) onSelect(key)
          }}
          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 sm:w-64"
        >
          <option value="">{placeholder}</option>
          {choices.map((metric) => (
            <option key={metric.key} value={metric.key}>
              {metric.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-500">
          {error}
        </p>
      )}

      {selected.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-400">已加载：</span>
          {selected.map((key) => {
            const label = metricLabel(optionalMetrics, key)
            return (
              <span
                key={key}
                className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs text-blue-700"
              >
                {label}
                <button
                  type="button"
                  aria-label={`移除${label}`}
                  onClick={() => onRemove(key)}
                  disabled={disabled}
                  className="ml-0.5 rounded-full px-1 leading-none text-blue-500 hover:bg-blue-100 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  ×
                </button>
              </span>
            )
          })}
        </div>
      )}
    </section>
  )
}
