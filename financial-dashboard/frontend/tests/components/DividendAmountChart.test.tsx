import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { cloneElement } from 'react'

/**
 * 组件层验证：标题、口径说明、X 轴年份标签能渲染。
 * 柱子的数值口径在 lib/dividend-view.test.ts 纯函数层锁定；jsdom 无真实
 * SVG 布局，不在组件层数柱子。
 */
vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>()
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) =>
      cloneElement(children, { width: 800, height: 400 } as never),
  }
})

import DividendAmountChart from '@/components/company/DividendAmountChart'
import type { DividendYearPoint } from '@/lib/api'

const data: DividendYearPoint[] = [
  { year: 2022, dividend: 0, year_end_close: 1500, yield_pct: 0, total_amount: 0 },
  { year: 2023, dividend: 30.88, year_end_close: 1800, yield_pct: 1.72, total_amount: 38.79 },
  { year: 2024, dividend: 51.55, year_end_close: 1600, yield_pct: 3.22, total_amount: 64.76 },
]

describe('DividendAmountChart', () => {
  it('渲染标题与口径说明', () => {
    render(<DividendAmountChart data={data} />)
    expect(screen.getByText('历年分红总额')).toBeTruthy()
    expect(screen.getByText(/每股分红/)).toBeTruthy()
  })

  it('渲染各年份 X 轴标签', () => {
    render(<DividendAmountChart data={data} />)
    expect(screen.getByText('2022')).toBeTruthy()
    expect(screen.getByText('2023')).toBeTruthy()
    expect(screen.getByText('2024')).toBeTruthy()
  })
})
