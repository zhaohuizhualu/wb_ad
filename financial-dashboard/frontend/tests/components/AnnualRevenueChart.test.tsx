import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { cloneElement } from 'react'

/**
 * 集成验证：点图例 → 折线真的从图上消失。
 *
 * chart-series 的纯函数测试只能证明「选中集算对了」，不能证明
 * `hide={!selected.includes(...)}` 这根线真的接到了 Recharts 上。
 * 这里挂载整张图，数 DOM 里的线条数，覆盖端到端链路。
 *
 * jsdom 下 ResponsiveContainer 拿不到尺寸，mock 成注入固定宽高的容器，
 * 让内部的 LineChart 能真正渲染。
 */
vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>()
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) =>
      cloneElement(children, { width: 800, height: 400 } as never),
  }
})

import AnnualRevenueChart from '@/components/company/AnnualRevenueChart'
import type { CoreMetric } from '@/lib/api'

const metrics = [
  { year: 2022, revenue: 100, gross_profit: 40, net_profit: 20 },
  { year: 2023, revenue: 120, gross_profit: 48, net_profit: 25 },
] as unknown as CoreMetric[]

const lineCount = (container: HTMLElement) =>
  container.querySelectorAll('.recharts-line').length

describe('AnnualRevenueChart 指标切换集成', () => {
  it('初始显示三条线，点「营业收入」后只剩一条', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <AnnualRevenueChart metrics={metrics} currency="CNY" />
    )
    expect(lineCount(container)).toBe(3)

    await user.click(screen.getByRole('button', { name: '营业收入' }))
    expect(lineCount(container)).toBe(1)
  })

  it('只看单项时点第二项 → 两条线；「全部显示」恢复三条', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <AnnualRevenueChart metrics={metrics} currency="CNY" />
    )

    await user.click(screen.getByRole('button', { name: '营业收入' }))
    expect(lineCount(container)).toBe(1)
    await user.click(screen.getByRole('button', { name: '毛利润' }))
    expect(lineCount(container)).toBe(2)

    await user.click(screen.getByRole('button', { name: '全部显示' }))
    expect(lineCount(container)).toBe(3)
  })
})
