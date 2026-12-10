import CollapsibleSection from '@/components/CollapsibleSection'
import type { QuarterlyMetric } from '@/lib/api'
import { formatCurrency, formatGrowth, formatPercent, growthColor } from '@/lib/format'

/**
 * 季度/半年度财务明细表。
 *
 * periodLabel 由调用方决定：港股与部分美股的上游只给半年数据，
 * 表头必须跟着变，否则「2024H1」会顶在「季度」列下。
 */
export default function QuarterlyMetricsTable({
  quarterly,
  currency,
  periodLabel,
}: {
  quarterly: QuarterlyMetric[]
  currency: string
  periodLabel: string
}) {
  return (
    <CollapsibleSection
      title={`${periodLabel}详细数据`}
      subtitle={`共 ${quarterly.length} 期 · 含同比/环比增速`}
    >
      <div className="max-h-[26rem] overflow-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">{periodLabel}</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">营业收入</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">营收同比</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">营收环比</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">净利润</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">净利同比</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">净利环比</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">毛利率</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">净利率</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {[...quarterly].reverse().map((item) => (
              <tr key={item.label} className="hover:bg-gray-50">
                <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-gray-900">{item.label}（{item.quarter}）</td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">{formatCurrency(item.revenue, currency)}</td>
                <td className={`whitespace-nowrap px-4 py-3 text-right text-sm font-medium ${growthColor(item.revenue_yoy)}`}>{formatGrowth(item.revenue_yoy)}</td>
                <td className={`whitespace-nowrap px-4 py-3 text-right text-sm font-medium ${growthColor(item.revenue_qoq)}`}>{formatGrowth(item.revenue_qoq)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">{formatCurrency(item.net_profit, currency)}</td>
                <td className={`whitespace-nowrap px-4 py-3 text-right text-sm font-medium ${growthColor(item.net_profit_yoy)}`}>{formatGrowth(item.net_profit_yoy)}</td>
                <td className={`whitespace-nowrap px-4 py-3 text-right text-sm font-medium ${growthColor(item.net_profit_qoq)}`}>{formatGrowth(item.net_profit_qoq)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">{formatPercent(item.gross_margin)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">{formatPercent(item.net_margin)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </CollapsibleSection>
  )
}
