import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import * as api from '@/lib/api'
import { useDividendYield } from '@/lib/hooks/useDividendYield'

vi.mock('@/lib/api', () => ({
  getDividendYieldHistory: vi.fn(),
}))

const mockApi = vi.mocked(api)

const response = (over = {}) => ({
  code: '600519.SH',
  supported: true,
  series: [
    { year: 2023, dividend: 30.88, year_end_close: 1800, yield_pct: 1.72 },
  ],
  ...over,
})

describe('useDividendYield', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('enabled 时加载数据', async () => {
    mockApi.getDividendYieldHistory.mockResolvedValue(response() as never)
    const { result } = renderHook(() => useDividendYield('600519.SH', true))
    await waitFor(() => expect(result.current.data).not.toBeNull())
    expect(mockApi.getDividendYieldHistory).toHaveBeenCalledWith('600519.SH')
    expect(result.current.data?.series).toHaveLength(1)
  })

  it('enabled=false 时不发请求（港美股）', async () => {
    const { result } = renderHook(() => useDividendYield('09992.HK', false))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(mockApi.getDividendYieldHistory).not.toHaveBeenCalled()
    expect(result.current.data).toBeNull()
  })

  it('请求失败时静默降级，不影响页面', async () => {
    mockApi.getDividendYieldHistory.mockRejectedValue(new Error('500'))
    const { result } = renderHook(() => useDividendYield('600519.SH', true))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data).toBeNull()
  })

  it('切换 code 时重新加载', async () => {
    mockApi.getDividendYieldHistory.mockResolvedValue(response() as never)
    const { result, rerender } = renderHook(
      ({ code }) => useDividendYield(code, true),
      { initialProps: { code: '600519.SH' } }
    )
    await waitFor(() => expect(result.current.data).not.toBeNull())
    rerender({ code: '000001.SZ' })
    await waitFor(() =>
      expect(mockApi.getDividendYieldHistory).toHaveBeenCalledWith('000001.SZ')
    )
  })
})
