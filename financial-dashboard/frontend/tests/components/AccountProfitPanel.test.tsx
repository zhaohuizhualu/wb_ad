import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { cloneElement } from 'react'
import AccountProfitPanel from '@/components/AccountProfitPanel'

/**
 * AccountProfitPanel：账户收益面板。
 *
 * 这个组件最显眼的是「汇总随筛选联动」——选了 2026 就只汇总 2026。
 * 汇总口径一旦算错（比如筛选后仍显示全部年份的合计），用户会基于
 * 错误数字做判断，所以这里把筛选联动作为主测点。
 * 红正绿负沿用全局 profitColor 约定，一并断言。
 *
 * 年度盈亏汇总图的数值口径在 lib/portfolio-calc.test.ts 纯函数层锁定；
 * jsdom 无真实 SVG 布局，组件层只验证标题与 X 轴年份标签。
 */

vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>()
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) =>
      cloneElement(children, { width: 800, height: 400 } as never),
  }
})

const api = vi.hoisted(() => ({
  getAccountProfits: vi.fn(),
  addAccountProfit: vi.fn(),
  updateAccountProfit: vi.fn(),
  deleteAccountProfit: vi.fn(),
}))

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return { ...actual, ...api }
})

const rows = [
  { id: 1, year: 2026, account: 'A股账户', profit: 10000, currency: 'CNY', notes: null, profit_cny: 10000 },
  { id: 2, year: 2026, account: '美股账户', profit: 500, currency: 'USD', notes: '老虎证券', profit_cny: 3600 },
  { id: 3, year: 2025, account: '港股账户', profit: -200, currency: 'HKD', notes: null, profit_cny: -180 },
]

const okResponse = {
  items: rows,
  total_cny: 13420,
  rates: { CNY: 1.0, USD: 7.2, HKD: 0.9 },
}

describe('AccountProfitPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getAccountProfits.mockResolvedValue(okResponse)
  })

  /** 表格行内容查询：账户名会同时出现在筛选下拉与表格行中，限定到行内查。 */
  const rowByText = (text: string) => {
    const el = screen
      .getAllByText(text)
      .find((node) => node.closest('tbody') !== null)
    expect(el, `表格行中应存在文本: ${text}`).toBeDefined()
    return el as HTMLElement
  }

  it('默认显示全部记录，合计为后端 total_cny', async () => {
    render(<AccountProfitPanel />)

    await waitFor(() => {
      expect(rowByText('A股账户')).toBeInTheDocument()
    })

    // 三条记录都在
    expect(rowByText('美股账户')).toBeInTheDocument()
    expect(rowByText('港股账户')).toBeInTheDocument()

    // 合计卡片与合计行都是全量 13420（formatCurrency 万位缩写 → +¥1.34万）
    expect(screen.getAllByText('+¥1.34万').length).toBeGreaterThanOrEqual(2)
    // 备注列渲染
    expect(rowByText('老虎证券')).toBeInTheDocument()
  })

  it('盈亏金额红正绿负', async () => {
    render(<AccountProfitPanel />)

    await waitFor(() => {
      expect(rowByText('+¥10,000.00')).toBeInTheDocument()
    })
    // 正值（+10,000）为红色
    expect(rowByText('+¥10,000.00').className).toContain('text-red-600')
    // 负值（-200 港币 → HK$-200.00，负号在币种符号之后）为绿色
    expect(rowByText('HK$-200.00').className).toContain('text-green-600')
  })

  it('按年度筛选后，汇总只统计该年度', async () => {
    const user = userEvent.setup()
    render(<AccountProfitPanel />)

    await waitFor(() => {
      expect(rowByText('A股账户')).toBeInTheDocument()
    })

    // 选择 2025 年度
    await user.selectOptions(screen.getByDisplayValue("全部年度"), '2025')

    // 2026 的两条从表格行中消失（下拉选项里的账户名不受影响）
    expect(screen.getAllByText('A股账户').every((n) => n.closest('tbody') === null)).toBe(true)
    expect(screen.getAllByText('美股账户').every((n) => n.closest('tbody') === null)).toBe(true)
    expect(rowByText('港股账户')).toBeInTheDocument()

    // 汇总卡片标题切换为「当前筛选」并只含 2025 的 -180
    expect(screen.getByText('当前筛选盈亏（人民币）')).toBeInTheDocument()
    expect(screen.getAllByText('-¥180.00').length).toBeGreaterThanOrEqual(1)

    // 合计行条数随筛选变化
    expect(screen.getByText(/合计（折算人民币，1 条）/)).toBeInTheDocument()
  })

  it('按账户筛选后，汇总只统计该账户', async () => {
    const user = userEvent.setup()
    render(<AccountProfitPanel />)

    await waitFor(() => {
      expect(rowByText('A股账户')).toBeInTheDocument()
    })

    await user.selectOptions(screen.getByDisplayValue("全部账户"), '美股账户')

    // 只剩美股账户一条：500 USD → 折人民币合计 3600
    expect(rowByText('+$500.00')).toBeInTheDocument()
    expect(screen.getAllByText('+¥3,600.00').length).toBeGreaterThanOrEqual(2)
  })

  it('渲染年度盈亏汇总图：标题与各年度 X 轴标签', async () => {
    render(<AccountProfitPanel />)

    await waitFor(() => {
      expect(rowByText('A股账户')).toBeInTheDocument()
    })

    // 图表标题
    expect(screen.getByText('年度盈亏汇总（全部账户，折人民币）')).toBeInTheDocument()
    // X 轴年份标签（表格年度列也会出现同文本，用 getAllByText）
    expect(screen.getAllByText('2025').length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('2026').length).toBeGreaterThanOrEqual(2)
  })

  it('清除筛选恢复全量汇总', async () => {
    const user = userEvent.setup()
    render(<AccountProfitPanel />)

    await waitFor(() => {
      expect(rowByText('A股账户')).toBeInTheDocument()
    })

    await user.selectOptions(screen.getByDisplayValue("全部年度"), '2025')
    expect(screen.getByText('当前筛选盈亏（人民币）')).toBeInTheDocument()

    await user.click(screen.getByText('清除筛选'))

    // 回到全量口径
    expect(screen.getByText('累计盈亏（人民币）')).toBeInTheDocument()
    expect(rowByText('港股账户')).toBeInTheDocument()
    expect(rowByText('A股账户')).toBeInTheDocument()
  })
})
