import CompanyLogo from '@/components/CompanyLogo'
import type { ScreenerResult } from '@/lib/api'

/**
 * 选股结果表。
 *
 * 三个均值列统一用红色加粗——红色在表头也标了，是为了强调「这几个数
 * 就是筛选依据」，与涨跌配色无关。值为 null 时显示短横线而不是 0%，
 * 因为「没有算出均值」和「均值为 0」是两件事。
 */
export default function ScreenerResults({
  results,
  message,
}: {
  results: ScreenerResult[]
  message: string
}) {
  return (
    <div className="mt-8">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-900">筛选结果</h2>
        <span className="text-sm text-gray-500">{message}</span>
      </div>

      {results.length === 0 ? (
        <div className="rounded-xl border border-gray-100 bg-white py-16 text-center text-gray-500 shadow-sm">
          没有找到符合条件的股票
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-100 bg-gray-50">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-600">#</th>
                <th className="px-4 py-3 font-medium text-gray-600">公司名称</th>
                <th className="px-4 py-3 font-medium text-gray-600">股票代码</th>
                <th className="px-4 py-3 font-medium text-gray-600">数据年份</th>
                <th className="px-4 py-3 font-medium text-gray-600">年数</th>
                <th className="px-4 py-3 font-medium text-gray-600">
                  <span className="text-red-600">毛利率</span>均值
                </th>
                <th className="px-4 py-3 font-medium text-gray-600">
                  <span className="text-red-600">净利率</span>均值
                </th>
                <th className="px-4 py-3 font-medium text-gray-600">
                  <span className="text-red-600">营收同比</span>均值
                </th>
                <th className="px-4 py-3 font-medium text-gray-600">操作</th>
              </tr>
            </thead>
            <tbody>
              {results.map((item, idx) => (
                <tr
                  key={item.code}
                  className="border-b border-gray-50 transition hover:bg-blue-50/50"
                >
                  <td className="px-4 py-3 text-gray-400">{idx + 1}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <CompanyLogo name={item.name} logoUrl="" />
                      <span className="font-medium text-gray-900">{item.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-600 font-mono">{item.code}</td>
                  <td className="px-4 py-3 text-gray-600">{item.year_range}</td>
                  <td className="px-4 py-3 text-gray-600">{item.year_count}</td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-red-600">
                      {item.avg_gross_margin !== null ? item.avg_gross_margin + '%' : '-'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-red-600">
                      {item.avg_net_margin !== null ? item.avg_net_margin + '%' : '-'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-red-600">
                      {item.avg_revenue_yoy !== null ? item.avg_revenue_yoy + '%' : '-'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <a
                      href={'/company/' + item.code}
                      className="text-blue-600 hover:underline"
                    >
                      查看详情 →
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
