/** 全站财务分析页面：指标检索、详情与候选项展示。 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AnalysisPage from '@/app/analysis/page'
import * as api from '@/lib/api'

vi.mock('@/components/analysis/MetricTrendChart', () => ({
  default: ({ series }: { series: unknown[] }) => (
    <div data-testid="metric-trend-chart">趋势图 {series.length} 家</div>
  ),
}))

const catalog: api.AnalysisCatalogResponse = {
  summary: { total: 3, ready: 2, planned: 1, categories: ['盈利', '估值'] },
  metrics: [
    {
      key: 'roe', label: '净资产收益率', aliases: ['ROE'],
      description: '股东投入资本的年度回报率',
      formula: '归母净利润 ÷ 平均归母净资产 × 100%',
      unit: 'percent', category: '盈利', markets: [],
      status: 'ready', source: '东财主指标', reason: '',
      coverage: { companies: 2, latest_year: 2025 },
    },
    {
      key: 'pe_ttm', label: '市盈率 TTM', aliases: ['PE'],
      description: '滚动市盈率', formula: '总市值 ÷ TTM归母净利润',
      unit: '倍', category: '估值', markets: ['港股'],
      status: 'ready', source: '东财港股主指标', reason: '',
      coverage: { companies: 1, latest_year: 2025 },
    },
    {
      key: 'ev_ebitda', label: 'EV/EBITDA', aliases: [],
      description: '企业价值倍数', formula: '企业价值 ÷ EBITDA',
      unit: '倍', category: '估值', markets: [],
      status: 'planned', source: '', reason: '依赖 EV 与 EBITDA',
      coverage: { companies: 0, latest_year: null },
    },
  ],
}

const detail: api.MetricDetailResponse = {
  metric: catalog.metrics[0],
  unit: 'percent',
  series: [
    {
      code: '600519.SH', name: '贵州茅台', market: 'A股',
      latest_year: 2025, latest: 32.53,
      points: [{ year: 2024, value: 34.2 }, { year: 2025, value: 32.53 }],
    },
    {
      code: 'NVDA.O', name: '英伟达', market: '美股',
      latest_year: 2025, latest: 101.49,
      points: [{ year: 2024, value: 90 }, { year: 2025, value: 101.49 }],
    },
  ],
}

beforeEach(() => {
  vi.restoreAllMocks()
  vi.spyOn(api, 'getAnalysisCatalog').mockResolvedValue(catalog)
  vi.spyOn(api, 'getAnalysisMetric').mockResolvedValue(detail)
  vi.spyOn(api, 'refreshAnalysisMetrics').mockResolvedValue({
    companies: 12, values: 400, failed: [],
  })
})

describe('AnalysisPage', () => {
  it('加载候选目录并展示总数与可查看/待接入状态', async () => {
    render(<AnalysisPage />)
    expect(await screen.findByText(/共 3 项候选指标/)).toBeTruthy()
    expect(screen.getByText('净资产收益率')).toBeTruthy()
    expect(screen.getAllByText('可查看').length).toBeGreaterThan(0)
    expect(screen.getAllByText('待接入').length).toBeGreaterThan(0)
  })

  it('搜索关键词可即时过滤指标卡片', async () => {
    render(<AnalysisPage />)
    await screen.findByText('净资产收益率')
    fireEvent.change(screen.getByPlaceholderText(/搜索财务指标/), {
      target: { value: '市盈率' },
    })
    expect(screen.queryByText('净资产收益率')).toBeNull()
    expect(screen.getByText('市盈率 TTM')).toBeTruthy()
  })

  it('点击可查看指标展示公式、跨公司排行与趋势图', async () => {
    render(<AnalysisPage />)
    fireEvent.click(await screen.findByText('净资产收益率'))
    await waitFor(() => expect(api.getAnalysisMetric).toHaveBeenCalledWith('roe'))
    expect(await screen.findByTestId('metric-trend-chart')).toBeTruthy()
    expect(screen.getByText('英伟达')).toBeTruthy()
    expect(screen.getByText(/101\.49%/)).toBeTruthy()
    expect(screen.getAllByText(/归母净利润 ÷ 平均归母净资产/).length).toBeGreaterThan(0)
  })

  it('点击待接入指标只展示原因，不请求详情数据', async () => {
    render(<AnalysisPage />)
    fireEvent.click(await screen.findByText('EV/EBITDA'))
    expect(await screen.findByText(/依赖 EV 与 EBITDA/)).toBeTruthy()
    expect(api.getAnalysisMetric).not.toHaveBeenCalled()
    expect(screen.queryByTestId('metric-trend-chart')).toBeNull()
  })

  it('刷新按钮调用刷新接口并提示结果', async () => {
    render(<AnalysisPage />)
    await screen.findByText(/共 3 项候选指标/)
    fireEvent.click(screen.getByRole('button', { name: /刷新指标数据/ }))
    await waitFor(() => expect(api.refreshAnalysisMetrics).toHaveBeenCalled())
    expect(await screen.findByText(/已刷新 12 家公司/)).toBeTruthy()
  })
})
