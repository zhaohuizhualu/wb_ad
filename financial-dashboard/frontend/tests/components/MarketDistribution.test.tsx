import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import MarketDistribution from '@/components/portfolio/MarketDistribution'
import type { PortfolioItem, PortfolioSummary } from '@/lib/api'

const summary = {
  markets: {}, grand_total: 0, grand_cost: 0, grand_profit: 0, grand_profit_rate: null,
  exchange_rates: { USD_CNY: 7, HKD_CNY: 0.9, updated_at: '2026-12-26 03:00' },
} as PortfolioSummary

const items = [
  { id: 1, code: '600519.SH', name: '贵州茅台', market: 'A股', shares: 100, avg_cost: 8, fee: null, last_price: 10, last_price_date: null, notes: null },
  { id: 2, code: '00700.HK', name: '腾讯', market: '港股', shares: 100, avg_cost: 8, fee: null, last_price: 10, last_price_date: null, notes: null },
  { id: 3, code: 'AAPL', name: '苹果', market: '美股', shares: 10, avg_cost: null, fee: null, last_price: 50, last_price_date: null, notes: null },
] as PortfolioItem[]

describe('MarketDistribution', () => {
  it('按市场展示折人民币市值、占比、只数与原币金额', () => {
    render(<MarketDistribution items={items} summary={summary} />)
    expect(screen.getByTestId('market-distribution')).toBeInTheDocument()

    const us = within(screen.getByTestId('market-card-美股'))
    expect(us.getByText('¥3,500.00')).toBeInTheDocument()
    expect(us.getByText('占比 64.81%')).toBeInTheDocument()
    expect(us.getByText('1 只')).toBeInTheDocument()
    expect(us.getByText('· 原币 $500.00')).toBeInTheDocument()

    const a = within(screen.getByTestId('market-card-A股'))
    expect(a.getByText('¥1,000.00')).toBeInTheDocument()
    expect(a.getByText('占比 18.52%')).toBeInTheDocument()
    expect(a.getByText(/\+¥200\.00/)).toBeInTheDocument()
    expect(a.getByText(/（\+25\.00%）/)).toBeInTheDocument()

    const hk = within(screen.getByTestId('market-card-港股'))
    expect(hk.getByText('¥900.00')).toBeInTheDocument()
    expect(hk.getByText('占比 16.67%')).toBeInTheDocument()
  })

  it('堆叠条按占比渲染宽度', () => {
    render(<MarketDistribution items={items} summary={summary} />)
    const bar = screen.getByTestId('market-bar-美股')
    expect(bar).toHaveStyle({ width: '64.81%' })
  })

  it('无持仓时显示空态提示', () => {
    render(<MarketDistribution items={[]} summary={null} />)
    expect(screen.getByTestId('market-distribution-empty')).toHaveTextContent('暂无持仓')
    expect(screen.queryByTestId('market-distribution')).not.toBeInTheDocument()
  })
})
