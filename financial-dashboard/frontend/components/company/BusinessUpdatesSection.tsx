import type { BusinessUpdate } from '@/lib/api'
import { yoyColor, yoyRange } from '@/lib/company-view'

/**
 * 业绩速报区块。
 *
 * 数据来自人工维护的 business_updates 表（不是自动抓取），所以它可能是空的，
 * 也可能是多条。空数组时整块不渲染，不留空白。
 */
export default function BusinessUpdatesSection({
  updates,
}: {
  updates: BusinessUpdate[]
}) {
  if (updates.length === 0) return null

  return (
    <div className="mb-8 space-y-4">
      {updates.map((update) => (
        <div
          key={update.id}
          className="rounded-lg border-l-4 border-red-500 bg-white p-6 shadow"
        >
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-xl font-bold text-red-600">{update.title}</h2>
              <p className="mt-1 text-sm text-gray-500">
                公告日期：{update.announce_date} · {update.report_year}年
                {update.report_period} · 数据来源：{update.source}
              </p>
            </div>
            <div className="text-right">
              <div className="text-sm text-gray-600">整体收益同比</div>
              <div className={'text-2xl font-bold ' + yoyColor(update.revenue_yoy_min)}>
                {yoyRange(update.revenue_yoy_min, update.revenue_yoy_max)}
              </div>
            </div>
          </div>

          <p className="mt-3 text-gray-700 leading-relaxed">{update.summary}</p>

          {update.regions && update.regions.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-sm font-semibold text-gray-700">
                分区域收益同比变化
              </h3>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
                {update.regions.map((region) => (
                  <div key={region.name} className="rounded-lg bg-gray-50 p-3 text-center">
                    <div className="text-sm text-gray-600">{region.name}</div>
                    <div className={'mt-1 text-lg font-bold ' + yoyColor(region.yoy_min)}>
                      {yoyRange(region.yoy_min, region.yoy_max)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {update.channels && update.channels.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-sm font-semibold text-gray-700">
                分渠道收益同比变化（中国市场）
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {update.channels.map((channel) => (
                  <div key={channel.name} className="rounded-lg bg-gray-50 p-3 text-center">
                    <div className="text-sm text-gray-600">{channel.name}</div>
                    <div className={'mt-1 text-lg font-bold ' + yoyColor(channel.yoy_min)}>
                      {yoyRange(channel.yoy_min, channel.yoy_max)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
