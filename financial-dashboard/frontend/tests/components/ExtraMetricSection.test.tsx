import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ExtraMetricSection from '@/components/company/ExtraMetricSection'
import type { CompanyMetricItem } from '@/lib/api/analysis'

vi.mock('@/components/ZoomableChart', () => ({
  default: ({ data, xKey }: { data: unknown[]; xKey: string }) => (
    <div data-testid="extra-chart-data" data-xkey={xKey}>
      {JSON.stringify(data)}
    </div>
  ),
}))

const annualMetrics: CompanyMetricItem[] = [
  {
    key: 'roe', label: '净资产收益率', category: '盈利', unit: 'percent',
    formula: '归母净利润 ÷ 平均归母净资产 × 100%',
    points: [{ year: 2023, value: 30 }, { year: 2024, value: 32 }],
    latest_year: 2024, latest: 32,
  },
  {
    key: 'dividend_yield', label: '历年股息率', category: '分红', unit: 'percent',
    formula: '每股派息 ÷ 年末收盘价',
    points: [{ year: 2023, value: 2.5 }, { year: 2024, value: 3.5 }],
    latest_year: 2024, latest: 3.5,
  },
]

const quarterlyMetrics: CompanyMetricItem[] = [
  {
    key: 'roe', label: '净资产收益率', category: '盈利', unit: 'percent',
    formula: '归母净利润 ÷ 平均归母净资产 × 100%',
    points: [
      { label: '2024Q1', year: 2024, value: 8 },
      { label: '2024H1', year: 2024, value: 17 },
    ],
    latest_year: 2024, latest: 17,
  },
]

describe('其他指标趋势 · 年度/季度切换', () => {
  it('选择指标后点击「季度」可切换到季度曲线与季度横轴', () => {
    render(<ExtraMetricSection annual={annualMetrics} quarterly={quarterlyMetrics} currency="CNY" />)
    const select = screen.getByRole('combobox', { name: '选择其他指标' })
    fireEvent.change(select, { target: { value: 'roe' } })

    const toggle = screen.getByTestId('extra-metric-period-toggle')
    const quarterButton = ['年度', '季度'].map((name) => screen.getByRole('button', { name }))
      .find((btn) => btn.textContent === '季度')!
    expect(quarterButton).not.toBeDisabled()
    expect(quarterButton.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(quarterButton)
    expect(quarterButton.getAttribute('aria-pressed')).toBe('true')
    expect(toggle.textContent).toContain('季度')
    const chart = screen.getByTestId('extra-chart-data')
    expect(chart.getAttribute('data-xkey')).toBe('label')
    expect(chart.textContent).toContain('2024Q1')
    expect(screen.getByText(/2 个季度/)).toBeInTheDocument()
  })

  it('没有季度数据的指标禁用季度按钮并说明原因；切换指标后回到年度', () => {
    render(<ExtraMetricSection annual={annualMetrics} quarterly={quarterlyMetrics} currency="CNY" />)
    const select = screen.getByRole('combobox', { name: '选择其他指标' })
    fireEvent.change(select, { target: { value: 'roe' } })
    fireEvent.click(screen.getByRole('button', { name: '季度' }))
    fireEvent.change(select, { target: { value: 'dividend_yield' } })

    const quarterButton = screen.getByRole('button', { name: '季度' })
    expect(quarterButton).toBeDisabled()
    expect(quarterButton.getAttribute('title')).toContain('暂无')
    expect(screen.getByRole('button', { name: '年度' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('extra-chart-data').getAttribute('data-xkey')).toBe('year')
  })
})
