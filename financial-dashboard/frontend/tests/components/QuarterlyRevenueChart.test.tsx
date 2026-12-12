import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { cloneElement } from 'react'

/**
 * 季度柱状图的指标切换集成验证（与年度折线图对称）。
 * 数 DOM 里的 .recharts-bar 组数，确认点图例真的隐藏/恢复柱子。
 */
vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>()
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) =>
      cloneElement(children, { width: 800, height: 400 } as never),
  }
})

import QuarterlyRevenueChart from '@/components/company/QuarterlyRevenueChart'
import type { QuarterlyMetric } from '@/lib/api'

const quarterly = [
  { label: '2022Q1', revenue: 100, gross_profit: 40, net_profit: 20 },
  { label: '2022Q2', revenue: 120, gross_profit: 48, net_profit: 25 },
] as unknown as QuarterlyMetric[]

const barCount = (container: HTMLElement) =>
  container.querySelectorAll('.recharts-bar').length

describe('QuarterlyRevenueChart 指标切换集成', () => {
  it('初始三组柱，点「净利润」后只剩一组，全部显示恢复三组', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <QuarterlyRevenueChart
        quarterly={quarterly}
        currency="CNY"
        periodLabel="单季度"
      />
    )
    expect(barCount(container)).toBe(3)

    await user.click(screen.getByRole('button', { name: '净利润' }))
    expect(barCount(container)).toBe(1)

    await user.click(screen.getByRole('button', { name: '全部显示' }))
    expect(barCount(container)).toBe(3)
  })
})
