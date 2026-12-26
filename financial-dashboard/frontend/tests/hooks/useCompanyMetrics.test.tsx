import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import * as api from '@/lib/api'
import { useCompanyMetrics } from '@/lib/hooks/useCompanyMetrics'
import type { MetricDefinition, MetricSelectionResponse } from '@/lib/api'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...actual,
    getMetricSelection: vi.fn(),
    updateMetricSelection: vi.fn(),
  }
})

const metric = (key: string, label: string, isDefault = false): MetricDefinition => ({
  key,
  label,
  description: '',
  unit: 'percent',
  category: '分红',
  scope: 'annual',
  default: isDefault,
  markets: isDefault ? [] : ['A股'],
})

const defaultMetrics = [metric('revenue', '营业收入', true)]
const optionalMetrics = [
  metric('dividend_yield', '历年股息率'),
  metric('dividend_amount', '历年分红总额'),
]

const response = (selected: string[]): MetricSelectionResponse => ({
  code: '600519.SH',
  default_metrics: defaultMetrics,
  optional_metrics: optionalMetrics,
  selected,
})

describe('useCompanyMetrics', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('加载公司指标配置', async () => {
    vi.mocked(api.getMetricSelection).mockResolvedValue(response(['dividend_yield']))
    const { result } = renderHook(() => useCompanyMetrics('600519.SH'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.defaultMetrics).toHaveLength(1)
    expect(result.current.optionalMetrics.map((m) => m.key)).toEqual([
      'dividend_yield',
      'dividend_amount',
    ])
    expect(result.current.selected).toEqual(['dividend_yield'])
    expect(result.current.error).toBe('')
  })

  it('加载扩展指标后保存并更新选择', async () => {
    vi.mocked(api.getMetricSelection).mockResolvedValue(response([]))
    vi.mocked(api.updateMetricSelection).mockResolvedValue(response(['dividend_yield']))
    const { result } = renderHook(() => useCompanyMetrics('600519.SH'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => {
      await result.current.selectMetric('dividend_yield')
    })
    expect(api.updateMetricSelection).toHaveBeenCalledWith('600519.SH', ['dividend_yield'])
    expect(result.current.selected).toEqual(['dividend_yield'])
  })

  it('移除指标时提交剩余列表', async () => {
    vi.mocked(api.getMetricSelection).mockResolvedValue(
      response(['dividend_yield', 'dividend_amount'])
    )
    vi.mocked(api.updateMetricSelection).mockResolvedValue(response(['dividend_amount']))
    const { result } = renderHook(() => useCompanyMetrics('600519.SH'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => {
      await result.current.removeMetric('dividend_yield')
    })
    expect(api.updateMetricSelection).toHaveBeenCalledWith('600519.SH', ['dividend_amount'])
    expect(result.current.selected).toEqual(['dividend_amount'])
  })

  it('保存失败时保留原选择并给出错误提示', async () => {
    vi.mocked(api.getMetricSelection).mockResolvedValue(response([]))
    vi.mocked(api.updateMetricSelection).mockRejectedValue(new Error('network'))
    const { result } = renderHook(() => useCompanyMetrics('600519.SH'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => {
      await result.current.selectMetric('dividend_yield')
    })
    expect(result.current.selected).toEqual([])
    expect(result.current.error).toBe('指标保存失败，请重试')
    expect(result.current.saving).toBe(false)
  })

  it('初始加载失败时不阻塞页面，仅展示错误', async () => {
    vi.mocked(api.getMetricSelection).mockRejectedValue(new Error('network'))
    const { result } = renderHook(() => useCompanyMetrics('09992.HK'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.optionalMetrics).toEqual([])
    expect(result.current.selected).toEqual([])
    expect(result.current.error).toBe('扩展指标加载失败，请稍后重试')
  })
})
