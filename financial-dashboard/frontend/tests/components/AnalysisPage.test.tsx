/** 全站财务分析页面：指标检索、详情与候选项展示。 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import AnalysisPage from '@/app/analysis/page'
import * as api from '@/lib/api'
import type { CategoryGuide } from '@/lib/api'

vi.mock('@/components/analysis/MetricTrendChart', () => ({
  default: ({ series }: { series: unknown[] }) => (
    <div data-testid="metric-trend-chart">趋势图 {series.length} 家</div>
  ),
}))

const guides: CategoryGuide[] = [
  {
    order: 1, category: '盈利', title: '赚钱能力强不强',
    question: '每做 100 元生意能留下多少？',
    intro: '利润率看生意本身赚不赚，资本回报看投入的效率。',
    tip: '留意回报是不是靠高杠杆堆出来的',
    total: 1, ready: 1, planned: 0,
    groups: [
      { name: '资本回报', desc: '股东投入资本的回报效率', keys: ['roe'], total: 1, ready: 1 },
    ],
  },
  {
    order: 2, category: '估值', title: '现在贵不贵',
    question: '按当前价格买入，是便宜还是贵？',
    intro: '看市值相对盈利与企业价值的倍数，判断估值高低。',
    tip: '估值要和自身历史及同行比',
    total: 2, ready: 1, planned: 1,
    groups: [
      { name: '常用倍数', desc: '市值相对盈利的倍数', keys: ['pe_ttm'], total: 1, ready: 1 },
      { name: '整体价值', desc: '整个公司的收购代价', keys: ['ev_ebitda'], total: 1, ready: 0 },
    ],
  },
]

const catalog: api.AnalysisCatalogResponse = {
  summary: { total: 3, ready: 2, planned: 1, categories: ['盈利', '估值'] },
  guides,
  metrics: [
    {
      key: 'roe', label: '净资产收益率', aliases: ['ROE'],
      description: '股东投入资本的年度回报率',
      plain: '股东每投 100 元一年赚回多少',
      formula: '归母净利润 ÷ 平均归母净资产 × 100%',
      unit: 'percent', category: '盈利', markets: [],
      status: 'ready', source: '东财主指标', reason: '',
      coverage: { companies: 2, latest_year: 2025 },
    },
    {
      key: 'pe_ttm', label: '市盈率 TTM', aliases: ['PE'],
      description: '滚动市盈率', plain: '多少年利润才抵得上市值',
      formula: '总市值 ÷ TTM归母净利润',
      unit: '倍', category: '估值', markets: ['港股'],
      status: 'ready', source: '东财港股主指标', reason: '',
      coverage: { companies: 1, latest_year: 2025 },
    },
    {
      key: 'ev_ebitda', label: 'EV/EBITDA', aliases: [],
      description: '企业价值倍数', plain: '整体收购代价是几年经营利润',
      formula: '企业价值 ÷ EBITDA',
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

  it('点击可查看指标展示跨公司排行与趋势图，展开解释后可见公式', async () => {
    render(<AnalysisPage />)
    fireEvent.click(await screen.findByText('净资产收益率'))
    await waitFor(() => expect(api.getAnalysisMetric).toHaveBeenCalledWith('roe'))
    expect(await screen.findByTestId('metric-trend-chart')).toBeTruthy()
    expect(screen.getByText('英伟达')).toBeTruthy()
    expect(screen.getByText(/101\.49%/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /指标解释/ }))
    const panel = screen.getByTestId('metric-explanation')
    expect(within(panel).getByText(/归母净利润 ÷ 平均归母净资产/)).toBeTruthy()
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

  it('默认展示分类导览：通俗标题、回答的问题、介绍、阅读建议与子分组', async () => {
    render(<AnalysisPage />)
    expect(await screen.findByText('赚钱能力强不强')).toBeTruthy()
    expect(screen.getByText('每做 100 元生意能留下多少？')).toBeTruthy()
    expect(screen.getByText(/利润率看生意本身赚不赚/)).toBeTruthy()
    expect(screen.getByText(/留意回报是不是靠高杠杆堆出来的/)).toBeTruthy()
    expect(screen.getByText('资本回报')).toBeTruthy()
    expect(screen.getByText('股东投入资本的回报效率')).toBeTruthy()
    expect(screen.getByText('股东每投 100 元一年赚回多少')).toBeTruthy()
  })

  it('点击分类胶囊只看该类导览，再点一次恢复全部', async () => {
    render(<AnalysisPage />)
    await screen.findByText('赚钱能力强不强')
    fireEvent.click(screen.getByRole('button', { name: /估值 · 现在贵不贵/ }))
    expect(screen.queryByText('赚钱能力强不强')).toBeNull()
    expect(screen.getByText('现在贵不贵')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /估值 · 现在贵不贵/ }))
    expect(screen.getByText('赚钱能力强不强')).toBeTruthy()
  })

  it('口语关键词可命中白话解读并只保留相关导览分组', async () => {
    render(<AnalysisPage />)
    await screen.findByText('赚钱能力强不强')
    fireEvent.change(screen.getByPlaceholderText(/搜索财务指标/), {
      target: { value: '多少年利润' },
    })
    expect(screen.queryByText('净资产收益率')).toBeNull()
    expect(screen.getByText('市盈率 TTM')).toBeTruthy()
    expect(screen.getByText('现在贵不贵')).toBeTruthy()
    expect(screen.queryByText('赚钱能力强不强')).toBeNull()
  })

  it('指标解释默认收起，点击后在趋势图下侧展开定义与白话解读', async () => {
    render(<AnalysisPage />)
    fireEvent.click(await screen.findByText('净资产收益率'))
    await screen.findByTestId('metric-trend-chart')
    expect(screen.queryByTestId('metric-explanation')).toBeNull()
    const toggle = screen.getByRole('button', { name: /指标解释/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(toggle)
    const panel = screen.getByTestId('metric-explanation')
    expect(within(panel).getByText('股东投入资本的年度回报率')).toBeTruthy()
    expect(within(panel).getByText('股东每投 100 元一年赚回多少')).toBeTruthy()
    expect(toggle.getAttribute('aria-expanded')).toBe('true')

    fireEvent.click(toggle)
    expect(screen.queryByTestId('metric-explanation')).toBeNull()
  })

  it('解释项位于趋势图之后，展开后不遮挡排行表', async () => {
    render(<AnalysisPage />)
    fireEvent.click(await screen.findByText('净资产收益率'))
    const chart = await screen.findByTestId('metric-trend-chart')
    fireEvent.click(screen.getByRole('button', { name: /指标解释/ }))
    const panel = screen.getByTestId('metric-explanation')
    expect(chart.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('待接入指标在原因下侧同样可展开解释', async () => {
    render(<AnalysisPage />)
    fireEvent.click(await screen.findByText('EV/EBITDA'))
    expect(await screen.findByText(/依赖 EV 与 EBITDA/)).toBeTruthy()
    expect(screen.queryByTestId('metric-explanation')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /指标解释/ }))
    const panel = screen.getByTestId('metric-explanation')
    expect(within(panel).getByText('企业价值倍数')).toBeTruthy()
    expect(within(panel).getByText('整体收购代价是几年经营利润')).toBeTruthy()
  })

  it('切换指标后解释项重新收起', async () => {
    render(<AnalysisPage />)
    fireEvent.click(await screen.findByText('净资产收益率'))
    await screen.findByTestId('metric-trend-chart')
    fireEvent.click(screen.getByRole('button', { name: /指标解释/ }))
    expect(screen.getByTestId('metric-explanation')).toBeTruthy()

    fireEvent.click(screen.getByText('市盈率 TTM'))
    await waitFor(() => expect(api.getAnalysisMetric).toHaveBeenCalledWith('pe_ttm'))
    expect(screen.queryByTestId('metric-explanation')).toBeNull()
  })
})
