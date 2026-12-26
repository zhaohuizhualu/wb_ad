import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CompanyDetail from '@/app/company/[code]/page'
import * as api from '@/lib/api'
import type { MetricDefinition } from '@/lib/api'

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
vi.mock('@/components/company/AnnualMetricsTable', () => ({ default: () => <div data-testid="annual-metrics-table" /> }))
vi.mock('@/components/company/QuarterlyRevenueChart', () => ({ default: () => <div data-testid="quarterly-revenue-chart" /> }))
vi.mock('@/components/company/QuarterlyMetricsTable', () => ({ default: () => <div data-testid="quarterly-metrics-table" /> }))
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

describe('CompanyDetail 扩展指标按需加载', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('A 股公司默认只展示标配，不自动请求或渲染股息指标', async () => {
    setup()
    render(<CompanyDetail params={{ code: '600519.SH' }} />)

    expect(await screen.findByLabelText('加载扩展指标')).toBeInTheDocument()
    expect(screen.getByTestId('annual-revenue-chart')).toBeInTheDocument()
    expect(screen.queryByTestId('dividend-yield-chart')).not.toBeInTheDocument()
    expect(screen.queryByTestId('dividend-amount-chart')).not.toBeInTheDocument()
    expect(api.getDividendYieldHistory).not.toHaveBeenCalled()
  })

  it('从下拉菜单加载股息率后保存并渲染，移除后消失', async () => {
    setup()
    const user = userEvent.setup()
    render(<CompanyDetail params={{ code: '600519.SH' }} />)

    const select = await screen.findByLabelText('加载扩展指标')
    await user.selectOptions(select, 'dividend_yield')

    await waitFor(() =>
      expect(api.updateMetricSelection).toHaveBeenCalledWith('600519.SH', ['dividend_yield'])
    )
    const chart = await screen.findByTestId('dividend-yield-chart')
    expect(chart).toHaveTextContent('2')
    expect(api.getDividendYieldHistory).toHaveBeenCalledWith('600519.SH')
    expect(screen.queryByTestId('dividend-amount-chart')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '移除历年股息率' }))
    await waitFor(() =>
      expect(api.updateMetricSelection).toHaveBeenLastCalledWith('600519.SH', [])
    )
    await waitFor(() =>
      expect(screen.queryByTestId('dividend-yield-chart')).not.toBeInTheDocument()
    )
  })

  it('只加载分红总额时只渲染对应图表', async () => {
    setup({ selected: ['dividend_amount'] })
    render(<CompanyDetail params={{ code: '600519.SH' }} />)

    expect(await screen.findByTestId('dividend-amount-chart')).toHaveTextContent('2')
    expect(screen.queryByTestId('dividend-yield-chart')).not.toBeInTheDocument()
  })

  it('港美股公司没有可加载的扩展指标，下拉框禁用', async () => {
    const hk = { ...company, code: '09992.HK', name: '泡泡玛特', currency: 'HKD' } as api.Company
    setup({ company: hk, optional: [], selected: [] })
    render(<CompanyDetail params={{ code: '09992.HK' }} />)

    const select = await screen.findByLabelText('加载扩展指标')
    expect(select).toBeDisabled()
    expect(select).toHaveTextContent('暂无可加载指标')
    expect(api.getDividendYieldHistory).not.toHaveBeenCalled()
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
