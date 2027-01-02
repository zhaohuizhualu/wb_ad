import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import CompanyDetail from '@/app/company/[code]/page'
import { ErrorState, NotFoundState, EmptyMetricsState, AutoFetchingState } from '@/components/company/CompanyPageState'
import * as api from '@/lib/api'
import type { MetricDefinition } from '@/lib/api'

// next/navigation 的 useRouter 在 jsdom 下没有 App Router 上下文会抛错，
// 用最小 mock 替代；back() 用来断言「返回上一页」走的是 router.back。
const backMock = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ back: backMock, push: vi.fn(), replace: vi.fn() }),
}))

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...actual,
    getCompanies: vi.fn(),
    getMetrics: vi.fn(),
    getQuarterlyMetrics: vi.fn(),
    getBusinessUpdates: vi.fn(),
    getMetricSelection: vi.fn(),
    updateMetricSelection: vi.fn(),
    getDividendYieldHistory: vi.fn(),
  }
})

vi.mock('@/components/ValuationPanel', () => ({ default: () => <div data-testid="valuation-panel" /> }))
vi.mock('@/components/company/BusinessUpdatesSection', () => ({ default: () => <div data-testid="business-updates" /> }))
vi.mock('@/components/company/SummaryCards', () => ({ default: () => <div data-testid="summary-cards" /> }))
vi.mock('@/components/company/AnnualRevenueChart', () => ({ default: () => <div data-testid="annual-revenue-chart" /> }))
vi.mock('@/components/company/AnnualMarginChart', () => ({ default: () => <div data-testid="annual-margin-chart" /> }))
vi.mock('@/components/company/AnnualGrowthChart', () => ({ default: () => <div data-testid="annual-growth-chart" /> }))
vi.mock('@/components/company/DividendYieldChart', () => ({
  default: ({ data }: { data: unknown[] }) => (
    <div data-testid="dividend-yield-chart">{data.length}</div>
  ),
}))
vi.mock('@/components/company/DividendAmountChart', () => ({
  default: ({ data }: { data: unknown[] }) => (
    <div data-testid="dividend-amount-chart">{data.length}</div>
  ),
}))

const metricDef = (key: string, label: string, isDefault: boolean): MetricDefinition => ({
  key,
  label,
  description: '',
  unit: 'percent',
  category: isDefault ? '盈利' : '分红',
  scope: 'annual',
  default: isDefault,
  markets: isDefault ? [] : ['A股'],
})

const defaultMetrics = [metricDef('revenue', '营业收入', true)]
const aShareOptional = [
  metricDef('dividend_yield', '历年股息率', false),
  metricDef('dividend_amount', '历年分红总额', false),
]

const company = {
  code: '600519.SH',
  name: '贵州茅台',
  currency: 'CNY',
  logo_url: null,
} as api.Company

const metric = {
  year: 2024,
  report_type: 'annual',
  revenue: 100,
  gross_profit: 50,
  net_profit: 30,
  gross_margin: 50,
  net_margin: 30,
  free_cash_flow: 20,
  revenue_yoy: 10,
  gross_profit_yoy: 8,
  net_profit_yoy: 9,
} as api.CoreMetric

const dividendResp = {
  code: '600519.SH',
  supported: true,
  series: [
    { year: 2023, dividend: 30, year_end_close: 1800, yield_pct: 1.72, total_amount: 38.79 },
    { year: 2024, dividend: 51, year_end_close: 1600, yield_pct: 3.22, total_amount: 64.76 },
  ],
} as api.DividendYieldResponse

const setup = (over: {
  company?: api.Company
  optional?: MetricDefinition[]
  selected?: string[]
} = {}) => {
  const c = over.company ?? company
  const optional = over.optional ?? aShareOptional
  const selected = over.selected ?? []
  vi.mocked(api.getCompanies).mockResolvedValue([c])
  vi.mocked(api.getMetrics).mockResolvedValue([metric])
  vi.mocked(api.getQuarterlyMetrics).mockResolvedValue([])
  vi.mocked(api.getBusinessUpdates).mockResolvedValue([])
  vi.mocked(api.getMetricSelection).mockResolvedValue({
    code: c.code,
    default_metrics: defaultMetrics,
    optional_metrics: optional,
    selected,
  })
  vi.mocked(api.updateMetricSelection).mockImplementation(async (code, keys) => ({
    code,
    default_metrics: defaultMetrics,
    optional_metrics: optional,
    selected: keys,
  }))
  vi.mocked(api.getDividendYieldHistory).mockResolvedValue(dividendResp)
}

describe('CompanyDetail 已保存的扩展指标渲染', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('只保存分红总额时只渲染对应图表', async () => {
    setup({ selected: ['dividend_amount'] })
    render(<CompanyDetail params={{ code: '600519.SH' }} />)

    expect(await screen.findByTestId('dividend-amount-chart')).toHaveTextContent('2')
    expect(screen.queryByTestId('dividend-yield-chart')).not.toBeInTheDocument()
  })

  it('已选指标没有可展示数据时给出空态而不是静默消失', async () => {
    setup({ selected: ['dividend_yield'] })
    vi.mocked(api.getDividendYieldHistory).mockResolvedValue({
      code: '600519.SH',
      supported: true,
      series: [],
    })
    render(<CompanyDetail params={{ code: '600519.SH' }} />)

    expect(await screen.findByTestId('dividend-yield-empty')).toHaveTextContent(
      '暂无可展示的股息率数据'
    )
    expect(screen.queryByTestId('dividend-yield-chart')).not.toBeInTheDocument()
  })
})

describe('公司详情页「返回上一页」', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    backMock.mockReset()
  })

  it('正文页的返回链接文案为「返回上一页」且不再写死回首页的文案', async () => {
    setup()
    render(<CompanyDetail params={{ code: '600519.SH' }} />)

    const link = await screen.findByRole('link', { name: /返回上一页/ })
    expect(link).toBeInTheDocument()
    expect(link).toHaveAttribute('href', '/')
    expect(screen.queryByText(/返回首页/)).not.toBeInTheDocument()
    // href 保留 /：新标签页或没有站内历史时仍能回首页
    expect(screen.queryByRole('link', { name: /返回首页/ })).not.toBeInTheDocument()
  })

  it('有站内历史时点击走 router.back()，而不是跳到首页', async () => {
    setup()
    render(<CompanyDetail params={{ code: '600519.SH' }} />)
    const link = await screen.findByRole('link', { name: /返回上一页/ })

    // jsdom 的 history 在各用例间共享；直接声明「有站内历史」这一前置条件，
    // 避免依赖之前用例对 history.length 的副作用。
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(2)

    link.click()
    expect(backMock).toHaveBeenCalledTimes(1)
  })

  it('没有站内历史时不调用 router.back()（交给 href="/" 回首页）', async () => {
    setup()
    render(<CompanyDetail params={{ code: '600519.SH' }} />)
    const link = await screen.findByRole('link', { name: /返回上一页/ })

    // 模拟直接打开 / 新标签页进来：history 只有当前这一条
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(1)

    link.click()
    expect(backMock).not.toHaveBeenCalled()
  })

  it('早退状态页（出错 / 不存在 / 空数据 / 自动拉取）同样显示「返回上一页」', () => {
    render(<ErrorState message="东财返回 502" />)
    expect(screen.getByRole('link', { name: /返回上一页/ })).toHaveAttribute('href', '/')
    expect(screen.queryByText(/返回首页/)).not.toBeInTheDocument()

    render(<NotFoundState code="000000.SZ" />)
    render(<EmptyMetricsState companyName="测试公司" refreshing={false} onRefresh={() => {}} />)
    render(<AutoFetchingState companyName="测试公司" code="000000.SZ" />)
    expect(screen.getAllByRole('link', { name: /返回上一页/ })).toHaveLength(4)
  })
})
