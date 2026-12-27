import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ScreenerPage from '@/app/screener/page'
import * as api from '@/lib/api'

vi.mock('@/lib/api', () => ({
  screenStocks: vi.fn(),
}))

const sampleResponse = {
  success: true,
  message: '找到 1 家符合条件的公司',
  total: 1,
  results: [
    {
      code: '600519.SH',
      name: '贵州茅台',
      currency: 'CNY',
      year_range: '2015-2025',
      year_count: 11,
      avg_gross_margin: 91.2,
      avg_net_margin: 50.1,
      avg_revenue_yoy: 15.0,
      metrics: {
        gross_margin: 91.2, net_margin: 50.1, revenue_yoy: 15.0,
        net_profit_yoy: 18.0, roe: 32.5, eps: 55.0,
        ocf_per_share: 48.0, dividend_yield: 2.4,
      },
    },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(api.screenStocks).mockResolvedValue(sampleResponse as any)
})

describe('筛选页：预设套餐', () => {
  it('顶部展示 4 个套餐，初始条件窗口为空', () => {
    render(<ScreenerPage />)
    expect(screen.getByText('质量型')).toBeTruthy()
    expect(screen.getByText('成长型')).toBeTruthy()
    expect(screen.getByText('红利型')).toBeTruthy()
    expect(screen.getByText('现金牛型')).toBeTruthy()
    expect(screen.getByTestId('condition-empty')).toBeTruthy()
    // 条件不再平铺：未选时不渲染任何条件行
    expect(screen.queryByTestId('selected-roe_min')).toBeNull()
  })

  it('点击质量型套餐：一键填入条件并自动开始筛选', async () => {
    render(<ScreenerPage />)
    fireEvent.click(screen.getByTestId('preset-quality'))

    await waitFor(() => expect(api.screenStocks).toHaveBeenCalledTimes(1))
    const params = vi.mocked(api.screenStocks).mock.calls[0][0] as Record<string, unknown>
    expect(params).toMatchObject({
      market: 'A股',
      start_year: 2015,
      gross_margin_min: 30,
      net_margin_min: 10,
      roe_min: 15,
    })
    expect(screen.getByTestId('selected-gross_margin_min')).toBeTruthy()
    expect(screen.getByTestId('selected-roe_min')).toBeTruthy()
    expect(screen.queryByTestId('condition-empty')).toBeNull()
    // 结果表按已选条件出列（条件行也显示同名标签，故按列头角色定位）
    expect(await screen.findByRole('columnheader', { name: 'ROE 均值' })).toBeTruthy()
  })

  it('套餐按钮反映激活状态，手动改条件后不再视为激活', async () => {
    render(<ScreenerPage />)
    fireEvent.click(screen.getByTestId('preset-quality'))
    await waitFor(() => expect(api.screenStocks).toHaveBeenCalled())
    expect(screen.getByTestId('preset-quality').getAttribute('aria-pressed')).toBe('true')

    fireEvent.change(screen.getByLabelText('ROE 均值阈值'), { target: { value: '20' } })
    expect(screen.getByTestId('preset-quality').getAttribute('aria-pressed')).toBe('false')
  })
})

describe('筛选页：空白条件窗口与增删', () => {
  it('点击添加条件 → 搜索 → 添加后出现在已选列表，选择器收起', () => {
    render(<ScreenerPage />)
    fireEvent.click(screen.getByTestId('add-condition'))
    expect(screen.getByTestId('condition-picker')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('搜索筛选条件'), { target: { value: '股息' } })
    // 搜索结果只剩「最新股息率」
    expect(screen.getByText('最新股息率')).toBeTruthy()
    expect(screen.queryByText('毛利率均值')).toBeNull()

    fireEvent.click(screen.getByText('最新股息率'))
    expect(screen.getByTestId('selected-dividend_yield_min')).toBeTruthy()
    expect(screen.queryByTestId('condition-picker')).toBeNull()
    expect(screen.queryByTestId('condition-empty')).toBeNull()
  })

  it('搜索无结果时给出提示', () => {
    render(<ScreenerPage />)
    fireEvent.click(screen.getByTestId('add-condition'))
    fireEvent.change(screen.getByLabelText('搜索筛选条件'), { target: { value: '不存在的条件' } })
    expect(screen.getByText('没有匹配的条件')).toBeTruthy()
  })

  it('已添加的条件在选择器里标记为已添加且不可重复添加', () => {
    render(<ScreenerPage />)
    fireEvent.click(screen.getByTestId('preset-quality'))
    fireEvent.click(screen.getByTestId('add-condition'))
    const added = screen.getAllByText('已添加')
    expect(added.length).toBe(3)
  })

  it('删除已选条件后该行消失', () => {
    render(<ScreenerPage />)
    fireEvent.click(screen.getByTestId('preset-quality'))
    expect(screen.getByTestId('selected-roe_min')).toBeTruthy()

    fireEvent.click(screen.getByLabelText('删除 ROE 均值'))
    expect(screen.queryByTestId('selected-roe_min')).toBeNull()
    expect(screen.getByTestId('selected-gross_margin_min')).toBeTruthy()
  })

  it('手动调整阈值后开始筛选，请求带上新阈值', async () => {
    render(<ScreenerPage />)
    fireEvent.click(screen.getByTestId('add-condition'))
    fireEvent.click(screen.getByText('ROE 均值'))
    fireEvent.change(screen.getByLabelText('ROE 均值阈值'), { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: '开始筛选' }))

    await waitFor(() => expect(api.screenStocks).toHaveBeenCalledTimes(1))
    expect(vi.mocked(api.screenStocks).mock.calls[0][0]).toMatchObject({ roe_min: 20 })
  })

  it('不添加任何条件也能直接筛选，请求不含任何阈值', async () => {
    render(<ScreenerPage />)
    fireEvent.click(screen.getByRole('button', { name: '开始筛选' }))
    await waitFor(() => expect(api.screenStocks).toHaveBeenCalledTimes(1))
    const params = vi.mocked(api.screenStocks).mock.calls[0][0] as Record<string, unknown>
    expect(Object.keys(params).sort()).toEqual(['market', 'start_year'])
  })

  it('重置清空已选条件与筛选结果', async () => {
    render(<ScreenerPage />)
    fireEvent.click(screen.getByTestId('preset-quality'))
    await screen.findByText('筛选结果')

    fireEvent.click(screen.getByRole('button', { name: '重置' }))
    expect(screen.getByTestId('condition-empty')).toBeTruthy()
    expect(screen.queryByText('筛选结果')).toBeNull()
    expect(screen.getByTestId('preset-quality').getAttribute('aria-pressed')).toBe('false')
  })
})

describe('筛选结果动态列', () => {
  it('按已选条件显示列与均值，空值显示短横线', async () => {
    vi.mocked(api.screenStocks).mockResolvedValue({
      ...sampleResponse,
      results: [
        { ...sampleResponse.results[0], metrics: { ...sampleResponse.results[0].metrics, roe: null } },
      ],
    } as any)
    render(<ScreenerPage />)
    fireEvent.click(screen.getByTestId('preset-quality'))
    await screen.findByText('筛选结果')

    expect(screen.getByRole('columnheader', { name: 'ROE 均值' })).toBeTruthy()
    expect(screen.getByText('91.2%')).toBeTruthy()
    expect(screen.getAllByText('-').length).toBeGreaterThanOrEqual(1)
  })

  it('无已选条件时退回默认三列（毛利率/净利率/营收同比）', async () => {
    render(<ScreenerPage />)
    fireEvent.click(screen.getByRole('button', { name: '开始筛选' }))
    await screen.findByText('筛选结果')
    expect(screen.getByRole('columnheader', { name: '毛利率均值' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: '净利率均值' })).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: '营收同比均值' })).toBeTruthy()
  })
})
