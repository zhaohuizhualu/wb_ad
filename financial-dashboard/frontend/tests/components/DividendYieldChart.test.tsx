import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { cloneElement } from 'react'

/**
 * 组件层验证：标题、说明文案、X 轴年份标签能渲染。
 *
 * 不在这里数柱子：jsdom 没有真实 SVG 布局引擎，Recharts 的 Bar 矩形
 * 不会生成可断言的 DOM（line 图可以，bar 图不行）。「null 不画柱 / 0 画柱」
 * 的口径在 lib/dividend-view.test.ts 的纯函数层锁定，Recharts 原生会跳过
 * null 值的柱，这层只保证组件把数据正确交给图表。
 */
vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>()
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) =>
      cloneElement(children, { width: 800, height: 400 } as never),
  }
})

import DividendYieldChart from '@/components/company/DividendYieldChart'
import type { DividendYearPoint } from '@/lib/api'

const data: DividendYearPoint[] = [
  { year: 2022, dividend: 0, year_end_close: 1500, yield_pct: 0, total_amount: 0 },
  { year: 2023, dividend: 30.88, year_end_close: 1800, yield_pct: 1.72, total_amount: 38.79 },
  { year: 2024, dividend: 51.55, year_end_close: 1600, yield_pct: 3.22, total_amount: 64.76 },
]

describe('DividendYieldChart', () => {
  it('渲染标题与口径说明', () => {
    render(<DividendYieldChart data={data} />)
    expect(screen.getByText('历年股息率')).toBeTruthy()
    expect(screen.getByText(/股息率 = 当年每股分红/)).toBeTruthy()
  })

  it('渲染各年份 X 轴标签', () => {
    render(<DividendYieldChart data={data} />)
    expect(screen.getByText('2022')).toBeTruthy()
    expect(screen.getByText('2023')).toBeTruthy()
    expect(screen.getByText('2024')).toBeTruthy()
  })
})
