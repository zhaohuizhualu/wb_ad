import type { PortfolioSummary } from '@/lib/api'
import { formatCurrency, formatNumber, profitColor } from '@/lib/portfolio-format'

/**
 * 持仓总览四卡。
 *
 * 收益率一栏的符号处理值得注意：`grand_profit_rate` 为 null 时显示短横线，
 * 而不是 0%——「没有成本数据」和「收益率为零」是两件事。
 */
export default function HoldingsSummary({ summary }: { summary: PortfolioSummary | null }) {
  if (!summary) return null

  const rate = summary.grand_profit_rate

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
      <div className="rounded-lg bg-white p-5 shadow">
        <div className="text-sm text-gray-500">总资产（人民币）</div>
        <div className="mt-1 text-2xl font-bold text-gray-900">{formatCurrency(summary.grand_total)}</div>
      </div>
      <div className="rounded-lg bg-white p-5 shadow">
        <div className="text-sm text-gray-500">总成本（人民币）</div>
        <div className="mt-1 text-2xl font-bold text-gray-900">{formatCurrency(summary.grand_cost)}</div>
      </div>
      <div className="rounded-lg bg-white p-5 shadow">
        <div className="text-sm text-gray-500">总盈亏</div>
        <div className={`mt-1 text-2xl font-bold ${profitColor(rate)}`}>
          {formatCurrency(summary.grand_profit)}
        </div>
      </div>
      <div className="rounded-lg bg-white p-5 shadow">
        <div className="text-sm text-gray-500">收益率</div>
        <div className={`mt-1 text-2xl font-bold ${profitColor(rate)}`}>
          {rate !== null && rate !== undefined
            ? (rate >= 0 ? '+' : '') + formatNumber(rate, 2) + '%'
            : '-'}
        </div>
      </div>
    </div>
  )
}
