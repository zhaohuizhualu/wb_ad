import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) =>
    <div data-testid="chart-container">{children}</div>,
  ComposedChart: ({ data, children }: { data: unknown[]; children: React.ReactNode }) =>
    <div data-testid="buffett-chart" data-points={data.length}>{children}</div>,
  Bar: ({ name }: { name: string }) => <span data-testid="chart-series">{name}</span>,
  Line: ({ name }: { name: string }) => <span data-testid="chart-series">{name}</span>,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  Legend: () => null,
  ReferenceLine: () => null,
  ReferenceArea: () => null,
}))

const payload = {
  source: 'World Bank Open Data',
  source_url: 'https://data.worldbank.org/indicator/CM.MKT.LCAP.CD',
  indicators: { market_cap: 'CM.MKT.LCAP.CD', gdp: 'NY.GDP.MKTP.CD' },
  unit: 'current US$',
  last_updated: '2026-12-16',
  fetched_at: '2026-12-26',
  markets: [
    {
      key: 'US', label: '美国', desc: '美国上市公司总市值 ÷ 美国 GDP',
      points: [
        { year: 2024, market_cap: 62e12, gdp: 29e12, ratio: 212.25 },
        { year: 2025, market_cap: 68.94e12, gdp: 30.77e12, ratio: 224.04 },
      ],
      latest: { year: 2025, market_cap: 68.94e12, gdp: 30.77e12, ratio: 224.04 },
    },
    {
      key: 'CN', label: '中国', desc: '中国境内上市公司总市值 ÷ 中国 GDP',
      points: [
        { year: 2024, market_cap: 11.76e12, gdp: 18.73e12, ratio: 62.77 },
        { year: 2025, market_cap: 15.51e12, gdp: 19.5e12, ratio: 79.54 },
      ],
      latest: { year: 2025, market_cap: 15.51e12, gdp: 19.5e12, ratio: 79.54 },
    },
    {
      key: 'WLD', label: '全球', desc: '全球上市公司总市值 ÷ 全球 GDP',
      points: [
        { year: 2024, market_cap: 115.09e12, gdp: 111.93e12, ratio: 102.82 },
        { year: 2025, market_cap: 141.3e12, gdp: 118.62e12, ratio: 119.12 },
      ],
      latest: { year: 2025, market_cap: 141.3e12, gdp: 118.62e12, ratio: 119.12 },
    },
  ],
}

const getBuffettIndicator = vi.fn()
const refreshBuffettIndicator = vi.fn()
vi.mock('@/lib/api', () => ({
  getBuffettIndicator: () => getBuffettIndicator(),
  refreshBuffettIndicator: () => refreshBuffettIndicator(),
}))

import MacroPage from '@/app/macro/page'

describe('宏观分析页面', () => {
  beforeEach(() => {
    getBuffettIndicator.mockReset().mockResolvedValue(payload)
    refreshBuffettIndicator.mockReset().mockResolvedValue(payload)
  })

  it('按美国、中国、全球顺序渲染三个图，每图含市值/GDP/比值三条序列', async () => {
    render(<MacroPage />)
    expect(await screen.findByText('美国上市公司总市值 ÷ 美国 GDP')).toBeTruthy()
    const charts = screen.getAllByTestId('buffett-chart')
    expect(charts).toHaveLength(3)
    expect(screen.getByText('中国境内上市公司总市值 ÷ 中国 GDP')).toBeTruthy()
    expect(screen.getByText('全球上市公司总市值 ÷ 全球 GDP')).toBeTruthy()

    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titles).toEqual([
      '美国 · 巴菲特指数', '中国 · 巴菲特指数', '全球 · 巴菲特指数',
    ])
    for (let i = 0; i < 3; i++) {
      expect(charts[i].getAttribute('data-points')).toBe('2')
    }
    // 每个图各三条序列：总市值、GDP、市值/GDP（巴菲特指数）
    expect(screen.getAllByTestId('chart-series').map((el) => el.textContent)).toEqual([
      '总市值', 'GDP', '市值/GDP（巴菲特指数）',
      '总市值', 'GDP', '市值/GDP（巴菲特指数）',
      '总市值', 'GDP', '市值/GDP（巴菲特指数）',
    ])
  })

  it('显示最新年份的市值、GDP 与比例区间', async () => {
    render(<MacroPage />)
    expect(await screen.findByText('224.0%')).toBeTruthy()
    expect(screen.getByText('68.94 万亿美元')).toBeTruthy()
    expect(screen.getByText('30.77 万亿美元')).toBeTruthy()
    expect(screen.getByText('显著高估')).toBeTruthy()
    expect(screen.getByText('79.5%')).toBeTruthy()
    expect(screen.getByText('偏低')).toBeTruthy()
    expect(screen.getByText('119.1%')).toBeTruthy()
    expect(screen.getByText('偏高')).toBeTruthy()
    expect(screen.getByText(/世界银行/)).toBeTruthy()
  })

  it('加载失败时给出可读错误', async () => {
    getBuffettIndicator.mockRejectedValue(new Error('请求失败: 500 /api/macro/buffett'))
    render(<MacroPage />)
    expect(await screen.findByText(/数据加载失败/)).toBeTruthy()
  })

  it('点击刷新按钮触发在线更新', async () => {
    render(<MacroPage />)
    await screen.findByText('美国 · 巴菲特指数')
    await userEvent.click(screen.getByRole('button', { name: '更新数据' }))
    await waitFor(() => expect(refreshBuffettIndicator).toHaveBeenCalledTimes(1))
  })
})
