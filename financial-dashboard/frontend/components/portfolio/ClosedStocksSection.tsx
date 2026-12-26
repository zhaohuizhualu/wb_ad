'use client'

import { useState } from 'react'
import type { ClosedStock, PortfolioSummary } from '@/lib/api'
import {
  MARKET_FILTER_ALL,
  calcClosedStockSectionTotals,
  filterByMarket,
  sortByCnyAmount,
} from '@/lib/portfolio-calc'
import { MARKET_OPTIONS, formatNumber, profitColor } from '@/lib/portfolio-format'
import ClosedStockForm from './ClosedStockForm'
import ClosedStockTable from './ClosedStockTable'

interface ClosedStocksSectionProps {
  items: ClosedStock[]
  summary: PortfolioSummary | null
  onChanged: () => Promise<void> | void
  onDelete: (id: number) => void
  onUpdate: (id: number, data: any) => Promise<void>
}

/** 合并后的已清仓股票板块：单一表格 + 市场列 + 筛选/联动汇总。 */
export default function ClosedStocksSection({
  items,
  summary,
  onChanged,
  onDelete,
  onUpdate,
}: ClosedStocksSectionProps) {
  const [marketFilter, setMarketFilter] = useState<string>(MARKET_FILTER_ALL)
  const visible = sortByCnyAmount(filterByMarket(items, marketFilter), summary, (i) => i.sell_total)
  const totals = calcClosedStockSectionTotals(items, summary, marketFilter)

  return (
    <div className="rounded-lg bg-white shadow">
      {/* 顶部第一行：市场筛选 */}
      <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-6 py-4">
        <h3 className="text-base font-bold text-gray-900">已清仓股票</h3>
        <label htmlFor="closed-stocks-market-filter" className="text-sm text-gray-500">市场</label>
        <select
          id="closed-stocks-market-filter"
          value={marketFilter}
          onChange={(e) => setMarketFilter(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value={MARKET_FILTER_ALL}>全部市场</option>
          {MARKET_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <span className="text-xs text-gray-400">共 {visible.length} 项</span>
      </div>

      {/* 顶部第二行：随筛选联动的汇总 */}
      <div data-testid="closed-stocks-totals" className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-6 py-3 text-sm">
        <div className="flex flex-wrap gap-4">
          <span className="text-gray-500">成本: <span className="font-semibold text-gray-900">{totals.currency}{formatNumber(totals.cost, 2)}</span></span>
          <span className="text-gray-500">盈亏: <span className={`font-semibold ${profitColor(totals.profitRate)}`}>
            {(totals.profit >= 0 ? '+' : '-')}{totals.currency}{formatNumber(Math.abs(totals.profit), 2)}
          </span></span>
          <span className={`font-semibold ${profitColor(totals.profitRate)}`}>
            {totals.profitRate !== null
              ? (totals.profitRate >= 0 ? '+' : '') + formatNumber(totals.profitRate, 2) + '%'
              : '-'}
          </span>
        </div>
        <span className="text-xs text-gray-400">
          {totals.convertedToCny ? '全部市场 · 按当日汇率折合人民币' : `${marketFilter} · 原币 ${totals.currency}`}
        </span>
      </div>

      <div className="p-3">
        <ClosedStockForm onAdded={onChanged} />
        <div className="max-h-[400px] overflow-y-auto rounded border border-gray-100">
          <ClosedStockTable items={visible} onDelete={onDelete} onUpdate={onUpdate} />
        </div>
      </div>
    </div>
  )
}
