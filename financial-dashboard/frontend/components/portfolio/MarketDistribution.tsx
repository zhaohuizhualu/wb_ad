import type { PortfolioItem, PortfolioSummary } from '@/lib/api'
import { calcMarketDistribution } from '@/lib/portfolio-distribution'
import { formatCurrency, formatNumber, profitColor } from '@/lib/portfolio-format'

const MARKET_BAR_COLOR: Record<string, string> = {
  'A股': 'bg-blue-500',
  '港股': 'bg-purple-500',
  '美股': 'bg-amber-500',
}

const barColor = (market: string) => MARKET_BAR_COLOR[market] || 'bg-slate-400'

const signedCny = (value: number) => `${value >= 0 ? '+' : '-'}${formatCurrency(Math.abs(value))}`

/**
 * 持仓市场分布：一根按占比堆叠的横条 + 各市场卡片。
 * 金额均先折人民币再算占比；手机单列、桌面三列。
 */
export default function MarketDistribution({
  items,
  summary,
}: {
  items: PortfolioItem[]
  summary: PortfolioSummary | null
}) {
  const slices = calcMarketDistribution(items, summary)

  if (slices.length === 0) {
    return (
      <div
        data-testid="market-distribution-empty"
        className="rounded-xl border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-400"
      >
        暂无持仓，添加持仓后这里会按市场展示分布情况
      </div>
    )
  }

  return (
    <div data-testid="market-distribution">
      <div className="mb-1 flex items-center justify-between text-xs text-gray-500">
        <span>按市场持仓市值占比（折人民币）</span>
        <span>共 {slices.length} 个市场</span>
      </div>
      <div
        className="flex h-3 w-full overflow-hidden rounded-full bg-gray-100"
        role="img"
        aria-label="各市场持仓市值占比"
      >
        {slices.map((s) => (
          <div
            key={s.market}
            data-testid={`market-bar-${s.market}`}
            className={barColor(s.market)}
            style={{ width: `${s.share ?? 0}%` }}
          />
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {slices.map((s) => (
          <div
            key={s.market}
            data-testid={`market-card-${s.market}`}
            className="rounded-xl border border-gray-100 bg-gray-50/70 p-4"
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${barColor(s.market)}`} />
                {s.market}
              </span>
              <span className="text-xs text-gray-500">{`${s.count} 只`}</span>
            </div>
            <div className="mt-2 text-xl font-bold text-gray-900">{formatCurrency(s.valueCny)}</div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
              <span>{`占比 ${s.share === null ? '-' : `${s.share.toFixed(2)}%`}`}</span>
              <span>{`· 原币 ${s.currency}${formatNumber(s.value, 2)}`}</span>
            </div>
            <div className="mt-1 text-xs">
              <span className="text-gray-500">浮动盈亏 </span>
              <span className={`font-medium ${profitColor(s.profitRate)}`}>
                {signedCny(s.profitCny)}
                {s.profitRate !== null && `（${s.profitRate >= 0 ? '+' : ''}${s.profitRate.toFixed(2)}%）`}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
