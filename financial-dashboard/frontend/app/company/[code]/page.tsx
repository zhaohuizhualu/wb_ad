'use client'

import Link from 'next/link'
import CompanyLogo from '@/components/CompanyLogo'
import ValuationPanel from '@/components/ValuationPanel'
import AnnualGrowthChart from '@/components/company/AnnualGrowthChart'
import AnnualMarginChart from '@/components/company/AnnualMarginChart'
import DividendYieldChart from '@/components/company/DividendYieldChart'
import DividendAmountChart from '@/components/company/DividendAmountChart'
import MetricCenter from '@/components/company/MetricCenter'
import ExtraMetricSection from '@/components/company/ExtraMetricSection'
import QualityTrendChart from '@/components/company/QualityTrendChart'
import AnnualMetricsTable from '@/components/company/AnnualMetricsTable'
import AnnualRevenueChart from '@/components/company/AnnualRevenueChart'
import BusinessUpdatesSection from '@/components/company/BusinessUpdatesSection'
import {
  AutoFetchingState,
  EmptyMetricsState,
  ErrorState,
  LoadingState,
  NotFoundState,
} from '@/components/company/CompanyPageState'
import QuarterlyMetricsTable from '@/components/company/QuarterlyMetricsTable'
import QuarterlyRevenueChart from '@/components/company/QuarterlyRevenueChart'
import SummaryCards from '@/components/company/SummaryCards'
import { buildSummaryCards, hasAnyYoy } from '@/lib/company-view'
import {
  isDividendSupported,
  prepareDividendAmountChart,
  prepareDividendChart,
} from '@/lib/dividend-view'
import { formatCurrencyName } from '@/lib/format'
import { useCompanyAnalysis } from '@/lib/hooks/useCompanyAnalysis'
import { useCompanyDetail } from '@/lib/hooks/useCompanyDetail'
import { useCompanyMetrics } from '@/lib/hooks/useCompanyMetrics'
import { useDividendYield } from '@/lib/hooks/useDividendYield'

/**
 * 公司详情页。
 *
 * 只负责三件事：取数据（useCompanyDetail）、判定当前该显示哪个状态、
 * 把数据分发给各展示组件。所有格式化、计算、表格、图表都已迁出，
 * 页面本身不再出现任何业务判断。
 */
export default function CompanyDetail({
  params,
}: {
  params: { code: string }
}) {
  const code = decodeURIComponent(params.code)
  const {
    company,
    metrics,
    quarterly,
    businessUpdates,
    loading,
    refreshing,
    autoFetching,
    error,
    refreshMsg,
    handleRefresh,
  } = useCompanyDetail(code)

  // 全站指标库的年度/季度序列：季度失败不影响年度选择与展示。
  const analysis = useCompanyAnalysis(code)

  // 扩展指标按公司按需加载：股息类指标只有在该公司主动选中后才请求数据，
  // 且失败/无数据只影响对应图表，不拖垮公司详情页主流程。
  const metricConfig = useCompanyMetrics(code)
  const { selected: selectedMetrics } = metricConfig
  const dividendSelected =
    selectedMetrics.includes('dividend_yield') || selectedMetrics.includes('dividend_amount')
  const dividendEnabled = isDividendSupported(code) && dividendSelected
  const { data: dividendData, loading: dividendLoading } = useDividendYield(code, dividendEnabled)
  const dividendChart = selectedMetrics.includes('dividend_yield')
    ? prepareDividendChart(dividendData)
    : null
  const dividendAmountChart = selectedMetrics.includes('dividend_amount')
    ? prepareDividendAmountChart(dividendData)
    : null

  // 早退顺序有语义：加载中 > 自动拉取中 > 出错 > 公司不存在 > 无数据。
  // 调整顺序会改变用户看到的提示，不是纯样式问题。
  if (loading) return <LoadingState />
  if (autoFetching) return <AutoFetchingState companyName={company?.name} code={code} />
  if (error) return <ErrorState message={error} />
  if (!company) return <NotFoundState code={code} />
  if (metrics.length === 0) {
    return (
      <EmptyMetricsState
        companyName={company.name}
        refreshing={refreshing}
        onRefresh={handleRefresh}
      />
    )
  }

  const companyName = company.name || code
  const latest = metrics[metrics.length - 1]
  const currency = company.currency || 'CNY'
  const currencyName = formatCurrencyName(currency)
  const periodLabel = quarterly.some((item) => item.period_type === 'half_year')
    ? '半年度'
    : '单季度'
  const summaryCards = buildSummaryCards(latest, currency)

  return (
    <main className="site-page min-h-screen p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6">
          <Link href="/" className="text-blue-600 hover:underline">
            ← 返回首页
          </Link>
        </div>

        <header className="mb-8 flex items-start justify-between">
          <div className="flex items-center gap-4">
            <CompanyLogo name={companyName} logoUrl={company.logo_url} size="sm" />
            <div>
              <h1 className="text-3xl font-bold">
                {companyName}
                <span className="ml-2 text-lg font-normal text-gray-500">
                  （{code}）
                </span>
              </h1>
              <p className="mt-1 text-gray-600">
                年度及{periodLabel}核心财务指标（{currencyName}，每日06:00自动更新）
              </p>
            </div>
          </div>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {refreshing ? '更新中...' : '数据更新'}
          </button>
        </header>

        {refreshMsg && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {refreshMsg}
          </div>
        )}

        <BusinessUpdatesSection updates={businessUpdates} />

        <SummaryCards cards={summaryCards} />

        <ValuationPanel code={code} netProfit={latest ? latest.net_profit : null} />

        <MetricCenter
          defaultCount={metricConfig.defaultMetrics.length}
          optionalMetrics={metricConfig.optionalMetrics}
          selected={selectedMetrics}
          loading={metricConfig.loading}
          saving={metricConfig.saving}
          error={metricConfig.error}
          onSelect={metricConfig.selectMetric}
          onRemove={metricConfig.removeMetric}
        />

        <AnnualRevenueChart metrics={metrics} quarterly={quarterly} currency={currency} />
        {dividendChart && <DividendYieldChart data={dividendChart} />}
        {selectedMetrics.includes('dividend_yield') && !dividendChart && (
          <div
            data-testid="dividend-yield-empty"
            className="mb-8 rounded-lg bg-white p-6 text-sm text-gray-500 shadow"
          >
            {dividendLoading ? '股息率数据加载中...' : '暂无可展示的股息率数据'}
          </div>
        )}
        {dividendAmountChart && <DividendAmountChart data={dividendAmountChart} />}
        {selectedMetrics.includes('dividend_amount') && !dividendAmountChart && (
          <div
            data-testid="dividend-amount-empty"
            className="mb-8 rounded-lg bg-white p-6 text-sm text-gray-500 shadow"
          >
            {dividendLoading ? '分红总额数据加载中...' : '暂无可展示的分红总额数据'}
          </div>
        )}
        <AnnualMarginChart metrics={metrics} quarterly={quarterly} />
        {hasAnyYoy(metrics) && <AnnualGrowthChart metrics={metrics} quarterly={quarterly} />}
        <QualityTrendChart annual={analysis.annual} quarterly={analysis.quarterly} />
        <ExtraMetricSection
          annual={analysis.annual}
          quarterly={analysis.quarterly}
          currency={currency}
          loading={analysis.loading}
        />
        <AnnualMetricsTable metrics={metrics} currency={currency} />

        {quarterly.length > 0 ? (
          <>
            <QuarterlyRevenueChart
              quarterly={quarterly}
              currency={currency}
              periodLabel={periodLabel}
            />
            <QuarterlyMetricsTable
              quarterly={quarterly}
              currency={currency}
              periodLabel={periodLabel}
            />
          </>
        ) : (
          <div className="rounded-lg bg-white p-6 text-gray-500 shadow">
            暂无{periodLabel}财务数据
          </div>
        )}
      </div>
    </main>
  )
}
