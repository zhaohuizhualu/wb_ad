import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SeriesLegend from '@/components/company/SeriesLegend'

/**
 * SeriesLegend：图表指标的可控图例按钮条。
 *
 * 关键契约：每个指标是「按下态」按钮（aria-pressed），反映受控的选中集；
 * 点击只回调、不改自身状态（由父组件用纯函数算出新状态）。
 * 「全部显示」在全选态禁用，避免无意义点击。
 */
const ITEMS = [
  { key: 'revenue', name: '营业收入', color: '#ef4444' },
  { key: 'gross_profit', name: '毛利润', color: '#f59e0b' },
  { key: 'net_profit', name: '净利润', color: '#3b82f6' },
]
const ALL_KEYS = ITEMS.map((i) => i.key)

describe('SeriesLegend', () => {
  it('渲染全部指标按钮，按选中集设置 aria-pressed', () => {
    render(
      <SeriesLegend
        items={ITEMS}
        allKeys={ALL_KEYS}
        selected={['revenue']}
        onToggle={vi.fn()}
        onReset={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: '营业收入' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '毛利润' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: '净利润' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('点击指标回调 onToggle 并带上该 key', async () => {
    const user = userEvent.setup()
    const onToggle = vi.fn()
    render(
      <SeriesLegend
        items={ITEMS}
        allKeys={ALL_KEYS}
        selected={ALL_KEYS}
        onToggle={onToggle}
        onReset={vi.fn()}
      />
    )
    await user.click(screen.getByRole('button', { name: '毛利润' }))
    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(onToggle).toHaveBeenCalledWith('gross_profit')
  })

  it('全选态下「全部显示」按钮禁用', () => {
    render(
      <SeriesLegend
        items={ITEMS}
        allKeys={ALL_KEYS}
        selected={ALL_KEYS}
        onToggle={vi.fn()}
        onReset={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: '全部显示' })).toBeDisabled()
  })

  it('部分选择态下「全部显示」可用，点击回调 onReset', async () => {
    const user = userEvent.setup()
    const onReset = vi.fn()
    render(
      <SeriesLegend
        items={ITEMS}
        allKeys={ALL_KEYS}
        selected={['revenue']}
        onToggle={vi.fn()}
        onReset={onReset}
      />
    )
    const reset = screen.getByRole('button', { name: '全部显示' })
    expect(reset).toBeEnabled()
    await user.click(reset)
    expect(onReset).toHaveBeenCalledTimes(1)
  })

  it('指标按钮用色块区分（颜色来自 items）', () => {
    const { container } = render(
      <SeriesLegend
        items={ITEMS}
        allKeys={ALL_KEYS}
        selected={ALL_KEYS}
        onToggle={vi.fn()}
        onReset={vi.fn()}
      />
    )
    const swatches = container.querySelectorAll('[data-swatch]')
    expect(swatches).toHaveLength(3)
    expect((swatches[0] as HTMLElement).style.backgroundColor).toBe('rgb(239, 68, 68)')
  })
})
