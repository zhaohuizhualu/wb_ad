import CollapsibleSection from '@/components/CollapsibleSection'
import type { CoreMetric } from '@/lib/api'
import { formatCurrency, formatGrowth, formatPercent, growthColor } from '@/lib/format'

/**
 * 年度财务明细表。
 *
 * 表格按「最新年份在最上」展示（倒数第二层 reverse），而 metrics 本身
 * 是旧→新——这个双重反转是页面最容易看错的地方，所以拆出来单独成文件。
 */
export default function AnnualMetricsTable({
  metrics,
  currency,
}: {
  metrics: CoreMetric[]
  currency: string
}) {
  return (
    <CollapsibleSection
      title="详细财务数据（年度）"
      subtitle={`共 ${metrics.length} 个年度 · 含同比增速`}
    >
      <div className="max-h-[26rem] overflow-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">年份</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">营业收入</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">营收同比</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">净利润</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">净利同比</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">毛利率</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">净利率</th>
              <th className="sticky top-0 z-10 bg-gray-50 px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">自由现金流</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {[...metrics].reverse().map((metric) => (
              <tr key={metric.year} className="hover:bg-gray-50">
                <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-gray-900">{metric.year}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">{formatCurrency(metric.revenue, currency)}</td>
                <td className={`whitespace-nowrap px-4 py-3 text-right text-sm font-medium ${growthColor(metric.revenue_yoy)}`}>{formatGrowth(metric.revenue_yoy)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">{formatCurrency(metric.net_profit, currency)}</td>
                <td className={`whitespace-nowrap px-4 py-3 text-right text-sm font-medium ${growthColor(metric.net_profit_yoy)}`}>{formatGrowth(metric.net_profit_yoy)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">{formatPercent(metric.gross_margin)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">{formatPercent(metric.net_margin)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">{formatCurrency(metric.free_cash_flow, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </CollapsibleSection>
  )
}
