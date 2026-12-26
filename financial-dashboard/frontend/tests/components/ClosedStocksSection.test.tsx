import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ClosedStocksSection from '@/components/portfolio/ClosedStocksSection'
import type { ClosedStock, PortfolioSummary } from '@/lib/api'

const summary = {
  exchange_rates: { USD_CNY: 7.2, HKD_CNY: 0.9, updated_at: '2026-12-26 03:00' },
} as PortfolioSummary

const cs = (over: Partial<ClosedStock> = {}) =>
  ({
    id: 1, code: '600519', name: '茅台', market: 'A股',
    buy_date: '2025-01-01', sell_date: '2025-06-01', shares: 100,
    buy_price: 8, sell_price: 10, fee: null, notes: null,
    buy_total: 800, sell_total: 1000, profit: 200, profit_rate: 25,
    holding_days: 150, annualized: 60,
    ...over,
  } as ClosedStock)

const items = [
  cs({ id: 1, code: '600519', name: '茅台', market: 'A股', buy_total: 800, sell_total: 1000, profit: 200 }),
  cs({ id: 2, code: '00700', name: '腾讯', market: '港股', buy_total: 1000, sell_total: 1200, profit: 200 }),
  cs({ id: 3, code: 'AAPL', name: '苹果', market: '美股', buy_total: 100, sell_total: 120, profit: 20 }),
]

const totals = () => within(screen.getByTestId('closed-stocks-totals'))
const body = () => within(screen.getByRole('table').querySelector('tbody') as HTMLElement)

describe('ClosedStocksSection', () => {
  it('默认全部市场，含市场列，明细原币、汇总折人民币', () => {
    render(
      <ClosedStocksSection
        items={items}
        summary={summary}
        onChanged={vi.fn()}
        onDelete={vi.fn()}
        onUpdate={vi.fn()}
      />
    )

    expect(screen.getByText('已清仓股票')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: '市场' })).toBeInTheDocument()
    expect(screen.getByText('共 3 项')).toBeInTheDocument()
    expect(body().getByText('A股')).toBeInTheDocument()
    expect(body().getByText('港股')).toBeInTheDocument()
    expect(body().getByText('美股')).toBeInTheDocument()
    // 明细仍用原市场货币
    expect(body().getByText('HK$1,200.00')).toBeInTheDocument()
    expect(body().getByText('$120.00')).toBeInTheDocument()
    // 汇总：800 + 1000*0.9 + 100*7.2 = 2420；200 + 200*0.9 + 20*7.2 = 524
    expect(totals().getByText('¥2,420.00')).toBeInTheDocument()
    expect(totals().getByText('+¥524.00')).toBeInTheDocument()
    expect(totals().getByText('全部市场 · 按当日汇率折合人民币')).toBeInTheDocument()
  })

  it('筛选港股后只显示港股行，汇总用港币原币', async () => {
    const user = userEvent.setup()
    render(
      <ClosedStocksSection
        items={items}
        summary={summary}
        onChanged={vi.fn()}
        onDelete={vi.fn()}
        onUpdate={vi.fn()}
      />
    )

    await user.selectOptions(screen.getByLabelText('市场'), '港股')

    expect(screen.getByText('共 1 项')).toBeInTheDocument()
    expect(body().queryByText('茅台')).not.toBeInTheDocument()
    expect(body().queryByText('苹果')).not.toBeInTheDocument()
    expect(body().getByText('腾讯')).toBeInTheDocument()
    expect(totals().getByText('HK$1,000.00')).toBeInTheDocument()
    expect(totals().getByText('+HK$200.00')).toBeInTheDocument()
    expect(totals().getByText('港股 · 原币 HK$')).toBeInTheDocument()
  })

  it('筛选美股用美元原币，切回默认恢复人民币汇总', async () => {
    const user = userEvent.setup()
    render(
      <ClosedStocksSection
        items={items}
        summary={summary}
        onChanged={vi.fn()}
        onDelete={vi.fn()}
        onUpdate={vi.fn()}
      />
    )

    const select = screen.getByLabelText('市场')
    await user.selectOptions(select, '美股')
    expect(totals().getByText('$100.00')).toBeInTheDocument()
    expect(totals().getByText('美股 · 原币 $')).toBeInTheDocument()

    await user.selectOptions(select, '全部')
    expect(screen.getByText('共 3 项')).toBeInTheDocument()
    expect(totals().getByText('¥2,420.00')).toBeInTheDocument()
  })

  it('按市场顺序（A股→港股→美股）排列，与金额大小无关', () => {
    const reversed = [
      cs({ id: 1, market: '美股', sell_total: 99999 }),
      cs({ id: 2, market: '港股', sell_total: 10000 }),
      cs({ id: 3, market: 'A股', sell_total: 1 }),
    ]
    render(
      <ClosedStocksSection
        items={reversed}
        summary={summary}
        onChanged={vi.fn()}
        onDelete={vi.fn()}
        onUpdate={vi.fn()}
      />
    )
    const markets = body().getAllByRole('row').map((row) => within(row).getAllByRole('cell')[2].textContent?.trim())
    expect(markets).toEqual(['A股', '港股', '美股'])
  })
})
