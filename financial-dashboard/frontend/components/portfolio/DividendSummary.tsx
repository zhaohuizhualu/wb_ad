import type { Dividend } from '@/lib/api'
import { formatCurrency, formatNumber, round2 } from '@/lib/portfolio-format'

/**
 * 股息总览四卡。
 *
 * 股息率分母是当前市值，所以只有同时有股息记录和持仓市值时才有意义；
 * 拿不到时显示短横线而不是 0%，避免「今年没分红」和「算不出来」混淆。
 *
 * 每市场的条数在这里现算，不额外维护一份统计——股息记录量级很小，
 * 重复计算的成本远低于保持两份数据一致的成本。
 */
export default function DividendSummary({
  dividends,
  totalCny,
  yearCny,
  yieldPct,
  currentYear,
}: {
  dividends: Dividend[]
  totalCny: number
  yearCny: number
  yieldPct: number | null
  currentYear: number
}) {
  const countBy = (market: string) => dividends.filter((d) => d.market === market).length

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
      <div className="rounded-lg bg-white p-5 shadow">
        <div className="text-sm text-gray-500">累计股息（人民币）</div>
        <div className="mt-1 text-2xl font-bold text-red-700">
          {dividends.length > 0 ? formatCurrency(round2(totalCny)) : '-'}
        </div>
      </div>
      <div className="rounded-lg bg-white p-5 shadow">
        <div className="text-sm text-gray-500">{currentYear} 年股息（人民币）</div>
        <div className="mt-1 text-2xl font-bold text-red-700">
          {dividends.length > 0 ? formatCurrency(round2(yearCny)) : '-'}
        </div>
      </div>
      <div className="rounded-lg bg-white p-5 shadow">
        <div className="text-sm text-gray-500">股息率（年股息 ÷ 当前市值）</div>
        <div className="mt-1 text-2xl font-bold text-gray-900">
          {yieldPct !== null ? formatNumber(yieldPct, 2) + '%' : '-'}
        </div>
      </div>
      <div className="rounded-lg bg-white p-5 shadow">
        <div className="text-sm text-gray-500">记录数</div>
        <div className="mt-1 text-2xl font-bold text-gray-900">
          {dividends.length} 条
          <span className="ml-2 text-sm font-normal text-gray-400">
            (A股{countBy('A股')} + 港股{countBy('港股')} + 美股{countBy('美股')})
          </span>
        </div>
      </div>
    </div>
  )
}
