import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PortfolioPage from '@/app/portfolio/page'
import * as api from '@/lib/api'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...actual,
    getPortfolio: vi.fn(),
    getPortfolioSummary: vi.fn(),
    getClosedStocks: vi.fn(),
    getClosedOptions: vi.fn(),
    getDividends: vi.fn(),
    addPortfolioItem: vi.fn(),
    refreshPortfolioPrices: vi.fn(),
    stockSearch: vi.fn(),
    updateClosedStock: vi.fn(),
    deleteClosedStock: vi.fn(),
    updateClosedOption: vi.fn(),
    deleteClosedOption: vi.fn(),
  }
})

vi.mock('@/components/YtdComparePanel', () => ({ default: () => <div data-testid="ytd-panel" /> }))
vi.mock('@/components/DecisionLogPanel', () => ({ default: () => <div data-testid="decision-log-panel" /> }))
vi.mock('@/components/DividendPanel', () => ({ default: () => <div data-testid="dividend-panel" /> }))
vi.mock('@/components/portfolio/HoldingsTable', () => ({ default: () => <div data-testid="holdings-table" /> }))
vi.mock('@/components/portfolio/ClosedStocksSection', () => ({ default: () => <div data-testid="closed-stocks-section" /> }))
vi.mock('@/components/portfolio/ClosedOptionsSection', () => ({ default: () => <div data-testid="closed-options-section" /> }))
vi.mock('@/components/portfolio/InvestmentNotesPanel', () => ({
  default: ({ stockOptions }: { stockOptions: { code: string }[] }) => (
    <div data-testid="notes-panel">{stockOptions.map((o) => o.code).join(',')}</div>
  ),
}))

const summary = {
  markets: {}, grand_total: 1000, grand_cost: 800, grand_profit: 200, grand_profit_rate: 25,
  exchange_rates: { USD_CNY: 7, HKD_CNY: 0.9, updated_at: '2026-12-26 03:00' },
} as api.PortfolioSummary

const items = [
  { id: 1, code: '600519.SH', name: '贵州茅台', market: 'A股', shares: 100, avg_cost: 8, fee: null, last_price: 10, last_price_date: null, notes: null },
] as api.PortfolioItem[]

describe('PortfolioPage 标签化分层', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.history.replaceState(null, '', '/portfolio')
    vi.mocked(api.getPortfolioSummary).mockResolvedValue(summary)
    vi.mocked(api.getPortfolio).mockResolvedValue(items)
    vi.mocked(api.getClosedStocks).mockResolvedValue([])
    vi.mocked(api.getClosedOptions).mockResolvedValue([])
    vi.mocked(api.getDividends).mockResolvedValue([])
  })

  it('默认显示总览：含三大摘要与市场分布', async () => {
    render(<PortfolioPage />)
    const overview = await screen.findByTestId('tab-panel-overview')
    expect(within(overview).getByTestId('market-distribution')).toBeInTheDocument()
    expect(within(overview).getByText('市场分布')).toBeInTheDocument()
    expect(screen.getByTestId('portfolio-tab-overview')).toHaveAttribute('aria-selected', 'true')
  })

  it('点击标签切换内容并同步 hash', async () => {
    const user = userEvent.setup()
    render(<PortfolioPage />)
    await screen.findByTestId('tab-panel-overview')

    await user.click(screen.getByTestId('portfolio-tab-holdings'))
    expect(screen.getByTestId('tab-panel-holdings')).toBeInTheDocument()
    expect(screen.queryByTestId('tab-panel-overview')).not.toBeInTheDocument()
    expect(screen.getByTestId('holdings-table')).toBeInTheDocument()
    expect(window.location.hash).toBe('#holdings')
  })

  it('无持仓时持仓标签显示空态', async () => {
    vi.mocked(api.getPortfolio).mockResolvedValue([])
    const user = userEvent.setup()
    render(<PortfolioPage />)
    await screen.findByTestId('tab-panel-overview')
    await user.click(screen.getByTestId('portfolio-tab-holdings'))
    expect(screen.getByText(/暂无持仓记录/)).toBeInTheDocument()
  })

  it('笔记标签渲染笔记面板并传入持仓与清仓股票选项', async () => {
    vi.mocked(api.getClosedStocks).mockResolvedValue([
      { id: 9, code: '00700.HK', name: '腾讯控股', market: '港股' } as api.ClosedStock,
    ])
    const user = userEvent.setup()
    render(<PortfolioPage />)
    await screen.findByTestId('tab-panel-overview')

    await user.click(screen.getByTestId('portfolio-tab-notes'))
    const panel = screen.getByTestId('notes-panel')
    expect(panel).toHaveTextContent('600519.SH')
    expect(panel).toHaveTextContent('00700.HK')
  })

  it('分析/股息/清仓标签各自渲染对应板块', async () => {
    const user = userEvent.setup()
    render(<PortfolioPage />)
    await screen.findByTestId('tab-panel-overview')

    await user.click(screen.getByTestId('portfolio-tab-analysis'))
    expect(screen.getByTestId('ytd-panel')).toBeInTheDocument()
    expect(screen.getByTestId('decision-log-panel')).toBeInTheDocument()

    await user.click(screen.getByTestId('portfolio-tab-dividends'))
    expect(screen.getByTestId('dividend-panel')).toBeInTheDocument()

    await user.click(screen.getByTestId('portfolio-tab-closed'))
    expect(screen.getByTestId('tab-panel-closed')).toHaveTextContent('暂无清仓记录')
  })

  it('初始 hash 决定打开哪个标签', async () => {
    window.history.replaceState(null, '', '/portfolio#notes')
    render(<PortfolioPage />)
    await screen.findByTestId('tab-panel-notes')
    expect(screen.getByTestId('notes-panel')).toBeInTheDocument()
    expect(screen.getByTestId('portfolio-tab-notes')).toHaveAttribute('aria-selected', 'true')
  })

  it('点击「添加持仓」切到持仓标签并展开表单', async () => {
    const user = userEvent.setup()
    render(<PortfolioPage />)
    await screen.findByTestId('tab-panel-overview')
    await user.click(screen.getByRole('button', { name: '添加持仓' }))
    expect(screen.getByTestId('tab-panel-holdings')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '确认添加' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '取消添加' })).toBeInTheDocument()
  })
})
