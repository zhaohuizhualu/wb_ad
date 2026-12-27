import CompanyLogo from '@/components/CompanyLogo'
import type { ScreenerResult } from '@/lib/api'
import {
  CONDITION_FIELDS,
  formatConditionValue,
  type ScreenerConditionField,
} from '@/lib/screener-conditions'

/** 没选条件直接筛选时，结果表仍展示这三个基础列。 */
const DEFAULT_RESULT_FIELDS: ScreenerConditionField[] = CONDITION_FIELDS.filter((f) =>
  ['gross_margin', 'net_margin', 'revenue_yoy'].includes(f.metric),
)

/** 旧结果字段（兼容无 metrics 的历史数据）。 */
const LEGACY_KEYS: Record<string, 'avg_gross_margin' | 'avg_net_margin' | 'avg_revenue_yoy'> = {
  gross_margin: 'avg_gross_margin',
  net_margin: 'avg_net_margin',
  revenue_yoy: 'avg_revenue_yoy',
}

function metricValue(item: ScreenerResult, metric: string): number | null {
  if (item.metrics && metric in item.metrics) return item.metrics[metric] ?? null
  const legacyKey = LEGACY_KEYS[metric]
  return legacyKey ? item[legacyKey] ?? null : null
}

/**
 * 选股结果表。
 *
 * 指标列由「当前已选条件」动态决定（无已选条件时退回默认三列），
 * 所以列头不再写死。值为 null 时显示短横线而不是 0%，
 * 因为「没有算出结果」和「结果为 0」是两件事。
 */
export default function ScreenerResults({
  results,
  message,
  columns,
}: {
  results: ScreenerResult[]
  message: string
  columns?: ScreenerConditionField[]
}) {
  const activeColumns = columns && columns.length > 0 ? columns : DEFAULT_RESULT_FIELDS

  return (
    <div className="mt-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-gray-900">筛选结果</h2>
        <span className="text-sm text-gray-500">{message}</span>
      </div>

      {results.length === 0 ? (
        <div className="rounded-xl border border-gray-100 bg-white py-16 text-center text-gray-500 shadow-sm">
          没有找到符合条件的股票
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-gray-100 bg-gray-50">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-600">#</th>
                <th className="px-4 py-3 font-medium text-gray-600">公司名称</th>
                <th className="px-4 py-3 font-medium text-gray-600">股票代码</th>
                <th className="px-4 py-3 font-medium text-gray-600">数据年份</th>
                <th className="px-4 py-3 font-medium text-gray-600">年数</th>
                {activeColumns.map((col) => (
                  <th key={col.key} className="whitespace-nowrap px-4 py-3 font-medium text-gray-600">
                    {col.label}
                  </th>
                ))}
                <th className="px-4 py-3 font-medium text-gray-600">操作</th>
              </tr>
            </thead>
            <tbody>
              {results.map((item, idx) => (
                <tr
                  key={item.code}
                  className="border-b border-gray-50 transition hover:bg-blue-50/50"
                >
                  <td className="px-4 py-3 text-gray-400">{idx + 1}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <CompanyLogo name={item.name} logoUrl="" />
                      <span className="font-medium text-gray-900">{item.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-gray-600">{item.code}</td>
                  <td className="px-4 py-3 text-gray-600">{item.year_range}</td>
                  <td className="px-4 py-3 text-gray-600">{item.year_count}</td>
                  {activeColumns.map((col) => {
                    const value = metricValue(item, col.metric)
                    return (
                      <td key={col.key} className="px-4 py-3">
                        <span className="font-semibold text-red-600">
                          {value !== null ? formatConditionValue(col, value) : '-'}
                        </span>
                      </td>
                    )
                  })}
                  <td className="px-4 py-3">
                    <a
                      href={'/company/' + item.code}
                      className="whitespace-nowrap text-blue-600 hover:underline"
                    >
                      查看详情 →
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
