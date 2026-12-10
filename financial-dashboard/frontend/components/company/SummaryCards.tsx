import { formatGrowth, growthColor } from '@/lib/format'
import type { SummaryCard } from '@/lib/company-view'

/**
 * 公司详情页顶部的六张汇总卡。
 *
 * 只有营收/毛利/净利带同比行，比率类指标（毛利率/净利率）与自由现金流
 * 没有同比，卡片高度会不一致——这是刻意保留的：强行补 0 或占位会让
 * 「没有同比数据」和「同比为 0%」看起来一样。
 */
export default function SummaryCards({ cards }: { cards: SummaryCard[] }) {
  if (cards.length === 0) {
    return (
      <div className="mb-8 rounded-lg bg-white p-6 text-gray-500 shadow">
        暂无年度财务数据
      </div>
    )
  }

  return (
    <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-6">
      {cards.map((card) => (
        <div key={card.label} className="rounded-lg bg-white p-4 shadow">
          <div className="text-sm text-gray-600">{card.label}</div>
          <div className="mt-1 text-xl font-bold">{card.value}</div>
          {card.growth !== undefined && card.growth !== null && (
            <div className={`mt-0.5 text-sm font-medium ${growthColor(card.growth)}`}>
              同比 {formatGrowth(card.growth)}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
