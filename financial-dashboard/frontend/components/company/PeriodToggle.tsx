'use client'

import type { Period, PeriodAvailability } from '@/lib/period-view'

interface PeriodToggleProps {
  value: Period
  onChange: (period: Period) => void
  availability: PeriodAvailability
  /** 半年度披露的公司显示「半年度」。 */
  periodLabel?: string
  testId?: string
}

/** 图表右上角的年度/季度切换。季度无数据时给出明确禁用原因。 */
export default function PeriodToggle({
  value,
  onChange,
  availability,
  periodLabel = '季度',
  testId = 'period-toggle',
}: PeriodToggleProps) {
  const base = 'rounded-md px-2.5 py-1 text-xs font-medium transition border'
  const active = 'border-blue-300 bg-blue-50 text-blue-700'
  const inactive = 'border-transparent text-gray-500 hover:text-blue-600'
  const disabled = !availability.available

  return (
    <div
      role="group"
      aria-label="时间粒度"
      data-testid={testId}
      className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-50 p-0.5"
    >
      <button
        type="button"
        aria-pressed={value === 'annual'}
        onClick={() => onChange('annual')}
        className={`${base} ${value === 'annual' ? active : inactive}`}
      >
        年度
      </button>
      <button
        type="button"
        aria-pressed={value === 'quarterly'}
        disabled={disabled}
        title={disabled ? availability.reason : undefined}
        onClick={() => !disabled && onChange('quarterly')}
        className={`${base} ${disabled ? 'border-transparent text-gray-400 opacity-60' : value === 'quarterly' ? active : inactive} disabled:cursor-not-allowed`}
      >
        {periodLabel}
      </button>
    </div>
  )
}
