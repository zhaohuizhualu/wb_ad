import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import HoldingsTable from '@/components/portfolio/HoldingsTable'
import type { PortfolioItem, PortfolioSummary } from '@/lib/api'

const summary = {
  exchange_rates: { USD_CNY: 7.2, HKD_CNY: 0.9, updated_at: '2026-12-26 03:00' },
} as PortfolioSummary

const items = [
  { id: 1, code: '600519', name: '茅台', market: 'A股', shares: 100, avg_cost: 8, last_price: 10, last_price_date: '2026-12-25', fee: null, notes: null },
  { id: 2, code: '00700', name: '腾讯', market: '港股', shares: 100, avg_cost: 8, last_price: 10, last_price_date: '2026-12-25', fee: null, notes: null },
  { id: 3, code: 'AAPL', name: '苹果', market: '美股', shares: 10, avg_cost: 8, last_price: 10, last_price_date: '2026-12-25', fee: null, notes: null },
] as PortfolioItem[]

const totals = () => within(screen.getByTestId('holdings-totals'))
const body = () => within(screen.getByRole('table').querySelector('tbody') as HTMLElement)

/**
 * 合并后的持仓板块：三个市场不再拆成三块，
 * 筛选行与汇总行必须同口径联动，且明细货币始终用原市场货币。
 */
describe('HoldingsTable', () => {
  it('默认显示全部市场，含市场列，汇总折合人民币', () => {
    render(<HoldingsTable items={items} summary={summary} onChanged={vi.fn()} onError={vi.fn()} />)

    expect(screen.getByText('持仓')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: '市场' })).toBeInTheDocument()
    expect(screen.getByText('共 3 项')).toBeInTheDocument()
    // 市场列标注三个不同市场
    expect(body().getByText('A股')).toBeInTheDocument()
    expect(body().getByText('港股')).toBeInTheDocument()
    expect(body().getByText('美股')).toBeInTheDocument()
    // 明细仍用原市场货币
    expect(body().getByText('HK$1,000.00')).toBeInTheDocument()
    expect(body().getByText('$100.00')).toBeInTheDocument()
    expect(body().getByText('¥1,000.00')).toBeInTheDocument()
    // 汇总：1000 + 900 + 720 = 2620 CNY
    expect(totals().getByText('¥2,620.00')).toBeInTheDocument()
    expect(totals().getByText('全部市场 · 按当日汇率折合人民币')).toBeInTheDocument()
  })

  it('筛选港股后只显示港股行，汇总用港币原币', async () => {
    const user = userEvent.setup()
    render(<HoldingsTable items={items} summary={summary} onChanged={vi.fn()} onError={vi.fn()} />)

    await user.selectOptions(screen.getByLabelText('市场'), '港股')

    expect(screen.getByText('共 1 项')).toBeInTheDocument()
    expect(body().queryByText('茅台')).not.toBeInTheDocument()
    expect(body().queryByText('苹果')).not.toBeInTheDocument()
    expect(body().getByText('腾讯')).toBeInTheDocument()
    expect(totals().getByText('HK$1,000.00')).toBeInTheDocument()
    expect(totals().getByText('HK$800.00')).toBeInTheDocument()
    expect(totals().getByText('港股 · 原币 HK$')).toBeInTheDocument()
  })

  it('筛选美股后汇总用美元原币，切回默认恢复人民币汇总', async () => {
    const user = userEvent.setup()
    render(<HoldingsTable items={items} summary={summary} onChanged={vi.fn()} onError={vi.fn()} />)

    const select = screen.getByLabelText('市场')
    await user.selectOptions(select, '美股')
    expect(totals().getByText('$100.00')).toBeInTheDocument()
    expect(totals().getByText('美股 · 原币 $')).toBeInTheDocument()

    await user.selectOptions(select, '全部')
    expect(screen.getByText('共 3 项')).toBeInTheDocument()
    expect(totals().getByText('¥2,620.00')).toBeInTheDocument()
  })

  it('按市场顺序（A股→港股→美股）排列，与金额大小无关', () => {
    const reversed = [
      { id: 1, code: 'AAPL', name: '苹果', market: '美股', shares: 100, avg_cost: 1, last_price: 100, last_price_date: '2026-12-25', fee: null, notes: null },
      { id: 2, code: '00700', name: '腾讯', market: '港股', shares: 100, avg_cost: 1, last_price: 10, last_price_date: '2026-12-25', fee: null, notes: null },
      { id: 3, code: '600519', name: '茅台', market: 'A股', shares: 10, avg_cost: 1, last_price: 2, last_price_date: '2026-12-25', fee: null, notes: null },
    ] as PortfolioItem[]
    render(<HoldingsTable items={reversed} summary={summary} onChanged={vi.fn()} onError={vi.fn()} />)

    const markets = body().getAllByRole('row').map((row) => within(row).getAllByRole('cell')[2].textContent?.trim())
    expect(markets).toEqual(['A股', '港股', '美股'])
  })
})
