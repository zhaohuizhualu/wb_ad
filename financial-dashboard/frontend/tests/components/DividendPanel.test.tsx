import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import DividendPanel from '@/components/DividendPanel'
import type { Dividend, PortfolioSummary } from '@/lib/api'

const summary = {
  exchange_rates: { USD_CNY: 7.2, HKD_CNY: 0.9, updated_at: '2026-12-26 03:00' },
} as PortfolioSummary

const dv = (over: Partial<Dividend> = {}) =>
  ({
    id: 1, code: '600519', name: '茅台', market: 'A股', shares: 100,
    dividend_per_share: 10, pay_date: '2026-06-01', notes: null, total: 1000,
    ...over,
  } as Dividend)

const items = [
  dv({ id: 1, code: '600519', name: '茅台', market: 'A股', total: 1000 }),
  dv({ id: 2, code: '00700', name: '腾讯', market: '港股', total: 100 }),
  dv({ id: 3, code: 'AAPL', name: '苹果', market: '美股', total: 10 }),
]

const totals = () => within(screen.getByTestId('dividend-totals'))
const body = () => within(screen.getByRole('table').querySelector('tbody') as HTMLElement)

describe('DividendPanel 合并板块', () => {
  it('默认全部市场，含市场列，明细原币、合计折人民币', () => {
    render(<DividendPanel items={items} summary={summary} loading={false} onChanged={vi.fn()} />)

    expect(screen.getByRole('columnheader', { name: '市场' })).toBeInTheDocument()
    expect(screen.getByText('共 3 项')).toBeInTheDocument()
    expect(body().getByText('A股')).toBeInTheDocument()
    expect(body().getByText('港股')).toBeInTheDocument()
    expect(body().getByText('美股')).toBeInTheDocument()
    expect(body().getByText('HK$100.00')).toBeInTheDocument()
    expect(body().getByText('$10.00')).toBeInTheDocument()
    // 1000 + 100*0.9 + 10*7.2 = 1162
    expect(totals().getByText('¥1,162.00')).toBeInTheDocument()
    expect(totals().getByText('3 条')).toBeInTheDocument()
    expect(totals().getByText('全部市场 · 按当日汇率折合人民币')).toBeInTheDocument()
  })

  it('筛选港股后只显示港股记录，合计用港币原币', async () => {
    const user = userEvent.setup()
    render(<DividendPanel items={items} summary={summary} loading={false} onChanged={vi.fn()} />)

    await user.selectOptions(screen.getByLabelText('市场'), '港股')

    expect(screen.getByText('共 1 项')).toBeInTheDocument()
    expect(body().queryByText('茅台')).not.toBeInTheDocument()
    expect(body().queryByText('苹果')).not.toBeInTheDocument()
    expect(body().getByText('腾讯')).toBeInTheDocument()
    expect(totals().getByText('HK$100.00')).toBeInTheDocument()
    expect(totals().getByText('1 条')).toBeInTheDocument()
    expect(totals().getByText('港股 · 原币 HK$')).toBeInTheDocument()
  })

  it('筛选美股用美元原币，切回默认恢复人民币合计', async () => {
    const user = userEvent.setup()
    render(<DividendPanel items={items} summary={summary} loading={false} onChanged={vi.fn()} />)

    const select = screen.getByLabelText('市场')
    await user.selectOptions(select, '美股')
    expect(totals().getByText('$10.00')).toBeInTheDocument()
    expect(totals().getByText('美股 · 原币 $')).toBeInTheDocument()

    await user.selectOptions(select, '全部')
    expect(totals().getByText('¥1,162.00')).toBeInTheDocument()
  })

  it('按市场顺序（A股→港股→美股）排列，与金额大小无关', () => {
    const reversed = [
      dv({ id: 1, market: '美股', total: 99999 }),
      dv({ id: 2, market: '港股', total: 10000 }),
      dv({ id: 3, market: 'A股', total: 1 }),
    ]
    render(<DividendPanel items={reversed} summary={summary} loading={false} onChanged={vi.fn()} />)
    const markets = body().getAllByRole('row').map((row) => within(row).getAllByRole('cell')[1].textContent?.trim())
    expect(markets).toEqual(['A股', '港股', '美股'])
  })
})
