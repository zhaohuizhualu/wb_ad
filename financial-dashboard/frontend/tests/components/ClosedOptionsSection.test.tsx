import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ClosedOptionsSection from '@/components/portfolio/ClosedOptionsSection'
import type { ClosedOption, PortfolioSummary } from '@/lib/api'

const summary = {
  exchange_rates: { USD_CNY: 7.2, HKD_CNY: 0.9, updated_at: '2026-12-26 03:00' },
} as PortfolioSummary

const co = (over: Partial<ClosedOption> = {}) =>
  ({
    id: 1, underlying_code: 'AAPL', contract_code: 'AAPL260119C200', market: '美股',
    option_type: 'Call', direction: 'Sell Call', strike_price: 200,
    open_date: '2025-01-01', close_date: '2025-02-01', contracts: 1, multiplier: 100,
    open_premium: 5, close_premium: 2, fee: null, notes: null,
    open_total: 500, close_total: 200, net_premium: 300, margin: 1000,
    profit_rate: 30, holding_days: 31, annualized: 300,
    ...over,
  } as ClosedOption)

const items = [
  co({ id: 1, underlying_code: '0700', contract_code: 'TCH260130C500', market: '港股', margin: 1000, net_premium: 100, close_total: 1100 }),
  co({ id: 2, underlying_code: 'AAPL', contract_code: 'AAPL260119C200', market: '美股', margin: 100, net_premium: 20, close_total: 120 }),
]

const totals = () => within(screen.getByTestId('closed-options-totals'))
const body = () => within(screen.getByRole('table').querySelector('tbody') as HTMLElement)

describe('ClosedOptionsSection', () => {
  it('默认全部市场，含市场列，明细原币、汇总折人民币', () => {
    render(
      <ClosedOptionsSection
        items={items}
        summary={summary}
        onChanged={vi.fn()}
        onDelete={vi.fn()}
        onUpdate={vi.fn()}
      />
    )

    expect(screen.getByText('已清仓期权')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: '市场' })).toBeInTheDocument()
    expect(screen.getByText('共 2 项')).toBeInTheDocument()
    expect(body().getByText('港股')).toBeInTheDocument()
    expect(body().getByText('美股')).toBeInTheDocument()
    expect(body().getByText('HK$1,100.00')).toBeInTheDocument()
    expect(body().getByText('$120.00')).toBeInTheDocument()
    // 保证金 1000*0.9 + 100*7.2 = 1620；净权利金 100*0.9 + 20*7.2 = 234
    expect(totals().getByText('¥1,620.00')).toBeInTheDocument()
    expect(totals().getByText('+¥234.00')).toBeInTheDocument()
    expect(totals().getByText('全部市场 · 按当日汇率折合人民币')).toBeInTheDocument()
  })

  it('筛选美股后只显示美股行，汇总用美元原币', async () => {
    const user = userEvent.setup()
    render(
      <ClosedOptionsSection
        items={items}
        summary={summary}
        onChanged={vi.fn()}
        onDelete={vi.fn()}
        onUpdate={vi.fn()}
      />
    )

    await user.selectOptions(screen.getByLabelText('市场'), '美股')

    expect(screen.getByText('共 1 项')).toBeInTheDocument()
    expect(body().queryByText('TCH260130C500')).not.toBeInTheDocument()
    expect(body().getByText('AAPL260119C200')).toBeInTheDocument()
    expect(totals().getByText('$100.00')).toBeInTheDocument()
    expect(totals().getByText('+$20.00')).toBeInTheDocument()
    expect(totals().getByText('美股 · 原币 $')).toBeInTheDocument()
  })

  it('按市场顺序（A股→港股→美股）排列，与金额大小无关', () => {
    const reversed = [
      co({ id: 1, market: '美股', close_total: 99999 }),
      co({ id: 2, market: '港股', close_total: 10000 }),
      co({ id: 3, market: 'A股', close_total: 1 }),
    ]
    render(
      <ClosedOptionsSection
        items={reversed}
        summary={summary}
        onChanged={vi.fn()}
        onDelete={vi.fn()}
        onUpdate={vi.fn()}
      />
    )
    const markets = body().getAllByRole('row').map((row) => within(row).getAllByRole('cell')[1].textContent?.trim())
    expect(markets).toEqual(['A股', '港股', '美股'])
  })
})
