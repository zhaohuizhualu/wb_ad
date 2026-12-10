'use client'

import { useState } from 'react'
import { currencyName, formatBigMoney as fmtBigMoney } from '@/lib/money'
import { roughValuation } from '@/lib/valuation-calc'

/**
 * 毛估估计算器。
 *
 * 三个滑块 + 四张结果卡。公式本身在 lib/valuation-calc.ts，
 * 这里只做输入与展示。
 *
 * 前置条件是净利润为正且市值可得——两者缺一，任何结果都没有意义，
 * 所以直接返回说明文案而不是显示 0 或 NaN。
 */
export default function RoughValuation({
  netProfit,
  marketCap,
  reportCurrency,
  marketCapLabel,
}: {
  netProfit: number | null
  marketCap: number | null // 已折算到财报货币的市值
  reportCurrency: string
  marketCapLabel: string // 当前市值卡片的展示文案（含原始币种值）
}) {
  const [growth, setGrowth] = useState('10')
  const [multiple, setMultiple] = useState('20')
  const [years, setYears] = useState('10')

  if (netProfit === null || netProfit === undefined || netProfit <= 0) {
    return <p className="text-sm text-gray-400">最新年度净利润为负或缺失，无法毛估估</p>
  }
  if (marketCap === null || marketCap === undefined) {
    return <p className="text-sm text-gray-400">市值数据缺失</p>
  }

  const n = parseInt(years) || 10
  const { futureProfit, intrinsicValue, margin } = roughValuation(
    netProfit,
    marketCap,
    parseFloat(growth),
    parseFloat(multiple),
    n
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-600">
            未来 {years} 年净利润增速
          </label>
          <div className="flex items-center gap-2">
            <input
              type="range" min="0" max="30" step="1" value={growth}
              onChange={(e) => setGrowth(e.target.value)}
              className="w-full"
            />
            <span className="w-14 text-right text-sm font-semibold text-gray-800">{growth}%</span>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-600">合理 PE 倍数</label>
          <div className="flex items-center gap-2">
            <input
              type="range" min="5" max="50" step="1" value={multiple}
              onChange={(e) => setMultiple(e.target.value)}
              className="w-full"
            />
            <span className="w-14 text-right text-sm font-semibold text-gray-800">{multiple}x</span>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-600">持有年数</label>
          <div className="flex items-center gap-2">
            <input
              type="range" min="3" max="20" step="1" value={years}
              onChange={(e) => setYears(e.target.value)}
              className="w-full"
            />
            <span className="w-14 text-right text-sm font-semibold text-gray-800">{years}年</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="rounded-lg bg-gray-50 p-3">
          <div className="text-xs text-gray-500">{years} 年后净利润</div>
          <div className="mt-1 text-lg font-bold text-gray-900">
            {fmtBigMoney(futureProfit, reportCurrency)}
          </div>
        </div>
        <div className="rounded-lg bg-gray-50 p-3">
          <div className="text-xs text-gray-500">毛估估市值（×{multiple}）</div>
          <div className="mt-1 text-lg font-bold text-gray-900">
            {fmtBigMoney(intrinsicValue, reportCurrency)}
          </div>
        </div>
        <div className="rounded-lg bg-gray-50 p-3">
          <div className="text-xs text-gray-500">当前市值（{currencyName(reportCurrency)}）</div>
          <div className="mt-1 text-lg font-bold text-gray-900">
            {fmtBigMoney(marketCap, reportCurrency)}
          </div>
          <div className="text-[10px] text-gray-400">{marketCapLabel}</div>
        </div>
        <div className={`rounded-lg p-3 ${margin > 0 ? 'bg-green-50' : 'bg-red-50'}`}>
          <div className="text-xs text-gray-500">隐含安全边际</div>
          <div className={`mt-1 text-lg font-bold ${margin > 0 ? 'text-green-700' : 'text-red-700'}`}>
            {margin > 0 ? '+' : ''}{margin.toFixed(1)}%
          </div>
        </div>
      </div>
      <p className="text-xs text-gray-400">
        段永平式毛估估：假设公司未来 {years} 年净利润每年增长 {growth}%，届时以 {multiple} 倍 PE 卖出（或视作合理估值）。
        安全边际为正说明当前价格低于该假设下的内在价值。它不精确，只帮你判断「贵不贵」。
      </p>
    </div>
  )
}
