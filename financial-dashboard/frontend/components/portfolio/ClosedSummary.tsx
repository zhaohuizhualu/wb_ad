import type { ClosedStock, ClosedOption } from '@/lib/api'
import { formatCurrency, formatNumber, profitColor, round2 } from '@/lib/portfolio-format'

/**
 * 清仓总览四卡。
 *
 * 成本为 0 时所有金额显示短横线：没有清仓记录时，「总盈亏 +0.00 元」
 * 会让人误以为是「打平」，实际是「没有数据」。
 */
export default function ClosedSummary({
  closedStocks,
  closedOptions,
  totals,
}: {
  closedStocks: ClosedStock[]
  closedOptions: ClosedOption[]
  totals: { cost: number; profit: number; profitRate: number | null }
}) {
  const { cost, profit, profitRate } = totals
  const hasData = closedStocks.length > 0 || closedOptions.length > 0

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
      <div className="rounded-lg bg-white p-5 shadow">
        <div className="text-sm text-gray-500">总成本（人民币）</div>
        <div className="mt-1 text-2xl font-bold text-gray-900">
          {hasData ? formatCurrency(round2(cost)) : '-'}
        </div>
      </div>
      <div className="rounded-lg bg-white p-5 shadow">
        <div className="text-sm text-gray-500">总盈亏</div>
        <div className={`mt-1 text-2xl font-bold ${profitColor(profitRate)}`}>
          {hasData ? (profit >= 0 ? '+' : '') + formatCurrency(round2(profit)) : '-'}
        </div>
      </div>
      <div className="rounded-lg bg-white p-5 shadow">
        <div className="text-sm text-gray-500">收益率</div>
        <div className={`mt-1 text-2xl font-bold ${profitColor(profitRate)}`}>
          {profitRate !== null ? (profitRate >= 0 ? '+' : '') + formatNumber(profitRate, 2) + '%' : '-'}
        </div>
      </div>
      <div className="rounded-lg bg-white p-5 shadow">
        <div className="text-sm text-gray-500">记录数</div>
        <div className="mt-1 text-2xl font-bold text-gray-900">
          {closedStocks.length + closedOptions.length} 条
          <span className="ml-2 text-sm font-normal text-gray-400">
            (股票{closedStocks.length} + 期权{closedOptions.length})
          </span>
        </div>
      </div>
    </div>
  )
}
