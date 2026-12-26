import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MetricCenter from '@/components/company/MetricCenter'
import type { MetricDefinition } from '@/lib/api'

const optional: MetricDefinition[] = [
  {
    key: 'dividend_yield',
    label: '历年股息率',
    description: '每股派息 ÷ 年末收盘价',
    unit: 'percent',
    category: '分红',
    scope: 'annual',
    default: false,
    markets: ['A股'],
  },
  {
    key: 'dividend_amount',
    label: '历年分红总额',
    description: '每股派息 × 总股本',
    unit: '亿元',
    category: '分红',
    scope: 'annual',
    default: false,
    markets: ['A股'],
  },
]

const baseProps = {
  defaultCount: 9,
  optionalMetrics: optional,
  selected: [] as string[],
  loading: false,
  saving: false,
  error: '',
  onSelect: vi.fn(),
  onRemove: vi.fn(),
}

describe('MetricCenter', () => {
  it('下拉框只列出尚未加载的可选指标，选中后回调', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<MetricCenter {...baseProps} selected={['dividend_yield']} onSelect={onSelect} />)

    expect(screen.getByText(/标配 9 项/)).toBeInTheDocument()
    const select = screen.getByLabelText('加载扩展指标') as HTMLSelectElement
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['', 'dividend_amount'])

    await user.selectOptions(select, 'dividend_amount')
    expect(onSelect).toHaveBeenCalledWith('dividend_amount')
  })

  it('展示已加载指标标签并能单独移除', async () => {
    const user = userEvent.setup()
    const onRemove = vi.fn()
    render(
      <MetricCenter
        {...baseProps}
        selected={['dividend_yield', 'dividend_amount']}
        onRemove={onRemove}
      />
    )

    expect(screen.getByText('已加载：')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '移除历年股息率' }))
    expect(onRemove).toHaveBeenCalledWith('dividend_yield')
  })

  it('没有可加载指标时禁用下拉框', () => {
    render(
      <MetricCenter
        {...baseProps}
        selected={['dividend_yield', 'dividend_amount']}
      />
    )
    const select = screen.getByLabelText('加载扩展指标') as HTMLSelectElement
    expect(select).toBeDisabled()
    expect(select).toHaveTextContent('暂无可加载指标')
  })

  it('加载或保存中禁用操作，出错时展示提示', () => {
    const { rerender } = render(<MetricCenter {...baseProps} loading />)
    expect(screen.getByLabelText('加载扩展指标')).toBeDisabled()
    expect(screen.getByLabelText('加载扩展指标')).toHaveTextContent('加载中...')

    rerender(
      <MetricCenter
        {...baseProps}
        optionalMetrics={optional}
        selected={['dividend_yield']}
        saving
        error="指标保存失败，请重试"
      />
    )
    expect(screen.getByLabelText('加载扩展指标')).toBeDisabled()
    expect(screen.getByRole('button', { name: '移除历年股息率' })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent('指标保存失败，请重试')
  })
})
