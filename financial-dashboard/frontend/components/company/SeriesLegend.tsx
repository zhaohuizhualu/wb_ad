'use client'

import { isAllSelected } from '@/lib/chart-series'

export interface SeriesItem {
  key: string
  name: string
  color: string
}

/**
 * 图表指标的可控图例按钮条。
 *
 * 用它替代 Recharts 原生 <Legend>：原生图例的点击是「隐藏该项」（反向语义），
 * 且选中状态由图表库内部维护、无法受控。这里改为受控按钮——点选只看单项、
 * 可多选叠加，状态由父组件用 lib/chart-series 的纯函数算出（见 ADR 0008）。
 *
 * 颜色用 bg-white / border-gray-200 / text-gray-600 等已 token 化的类，
 * 深色模式自动适配；色块颜色随 items 传入，与折线/柱同色。
 */
export default function SeriesLegend({
  items,
  allKeys,
  selected,
  onToggle,
  onReset,
}: {
  items: SeriesItem[]
  allKeys: string[]
  selected: string[]
  onToggle: (key: string) => void
  onReset: () => void
}) {
  const all = isAllSelected(selected, allKeys)

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-gray-500">显示指标：</span>
      {items.map((item) => {
        const active = selected.includes(item.key)
        return (
          <button
            key={item.key}
            type="button"
            aria-pressed={active}
            aria-label={item.name}
            onClick={() => onToggle(item.key)}
            className={
              'inline-flex items-center gap-1.5 rounded border px-2 py-1 font-medium transition ' +
              (active
                ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-100 dark:text-blue-800'
                : 'border-gray-200 bg-white text-gray-500 hover:border-blue-300 hover:text-blue-600 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-400')
            }
          >
            <span
              data-swatch
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: item.color }}
            />
            {item.name}
          </button>
        )
      })}
      <button
        type="button"
        aria-label="全部显示"
        onClick={onReset}
        disabled={all}
        className="rounded border border-gray-200 px-2 py-1 font-medium text-gray-600 transition hover:border-blue-300 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-600 dark:text-gray-300"
      >
        全部显示
      </button>
    </div>
  )
}
