import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import * as api from '@/lib/api'
import { useCompanyDetail } from '@/lib/hooks/useCompanyDetail'

vi.mock('@/lib/api', () => ({
  getCompanies: vi.fn(),
  getMetrics: vi.fn(),
  getQuarterlyMetrics: vi.fn(),
  getBusinessUpdates: vi.fn(),
  refreshCompanyData: vi.fn(),
}))

const mockApi = vi.mocked(api)

const company = { code: 'NVDA.O', name: '英伟达', currency: 'USD' } as api.Company
const metric = (year: number, revenue: number) =>
  ({ year, revenue } as unknown as api.CoreMetric)

describe('useCompanyDetail', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    // hook 内部有 console.error，失败分支会刷屏，测试里静音
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockApi.getQuarterlyMetrics.mockResolvedValue([])
    mockApi.getBusinessUpdates.mockResolvedValue([])
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('正常加载：年度指标按旧→新排序', async () => {
    // 接口约定返回新→旧
    mockApi.getCompanies.mockResolvedValue([company])
    mockApi.getMetrics.mockResolvedValue([metric(2024, 200), metric(2023, 100)])

    const { result } = renderHook(() => useCompanyDetail('NVDA.O'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.company).toEqual(company)
    expect(result.current.metrics.map((m) => m.year)).toEqual([2023, 2024])
    expect(result.current.error).toBe('')
  })

  it('年度为空但有公司时自动触发拉取，并按刷新后的结果渲染', async () => {
    mockApi.getCompanies.mockResolvedValue([company])
    mockApi.getMetrics
      .mockResolvedValueOnce([]) // 首次为空
      .mockResolvedValueOnce([metric(2024, 300)]) // 刷新后拿到
    mockApi.refreshCompanyData.mockResolvedValue({
      message: 'ok',
      annual_records: 1,
      quarter_records: 4,
    } as never)

    const { result } = renderHook(() => useCompanyDetail('NVDA.O'))

    await waitFor(() => expect(result.current.autoFetching).toBe(false))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(mockApi.refreshCompanyData).toHaveBeenCalledWith('NVDA.O')
    expect(result.current.metrics).toHaveLength(1)
    expect(result.current.error).toBe('')
  })

  it('自动拉取后仍无数据时给出可操作提示', async () => {
    mockApi.getCompanies.mockResolvedValue([company])
    mockApi.getMetrics.mockResolvedValue([])
    mockApi.refreshCompanyData.mockResolvedValue({
      message: 'ok',
      annual_records: 0,
      quarter_records: 0,
    } as never)

    const { result } = renderHook(() => useCompanyDetail('NVDA.O'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('未能获取到财务数据，请稍后手动刷新重试')
  })

  it('自动拉取抛错时提示改用按钮重试', async () => {
    mockApi.getCompanies.mockResolvedValue([company])
    mockApi.getMetrics.mockResolvedValue([])
    mockApi.refreshCompanyData.mockRejectedValue(new Error('上游超时'))

    const { result } = renderHook(() => useCompanyDetail('NVDA.O'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('财务数据自动加载失败，请稍后点击「刷新数据」重试')
    expect(result.current.autoFetching).toBe(false)
  })

  it('公司列表失败时整体报错', async () => {
    mockApi.getCompanies.mockRejectedValue(new Error('网络错误'))
    mockApi.getMetrics.mockResolvedValue([])

    const { result } = renderHook(() => useCompanyDetail('NVDA.O'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('财务数据加载失败，请稍后重试')
    expect(result.current.company).toBeNull()
  })

  it('公司不在列表里时 company 为 null 且不触发自动拉取', async () => {
    mockApi.getCompanies.mockResolvedValue([])
    mockApi.getMetrics.mockResolvedValue([])

    const { result } = renderHook(() => useCompanyDetail('UNKNOWN'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.company).toBeNull()
    expect(mockApi.refreshCompanyData).not.toHaveBeenCalled()
  })

  it('季度与速报失败被单独吞掉，不影响年度数据展示', async () => {
    mockApi.getCompanies.mockResolvedValue([company])
    mockApi.getMetrics.mockResolvedValue([metric(2024, 100)])
    mockApi.getQuarterlyMetrics.mockRejectedValue(new Error('季度接口挂了'))
    mockApi.getBusinessUpdates.mockRejectedValue(new Error('速报接口挂了'))

    const { result } = renderHook(() => useCompanyDetail('NVDA.O'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.metrics).toHaveLength(1)
    expect(result.current.quarterly).toEqual([])
    expect(result.current.businessUpdates).toEqual([])
    expect(result.current.error).toBe('')
  })

  it('手动刷新成功后拼出记录数提示', async () => {
    mockApi.getCompanies.mockResolvedValue([company])
    mockApi.getMetrics.mockResolvedValue([metric(2024, 100)])
    mockApi.refreshCompanyData.mockResolvedValue({
      message: '同步完成',
      annual_records: 5,
      quarter_records: 18,
    } as never)

    const { result } = renderHook(() => useCompanyDetail('NVDA.O'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await result.current.handleRefresh()

    await waitFor(() => expect(result.current.refreshing).toBe(false))
    expect(result.current.refreshMsg).toBe('同步完成 (年度5条 / 季度18条)')
  })

  it('手动刷新失败时错误信息带原始原因', async () => {
    mockApi.getCompanies.mockResolvedValue([company])
    mockApi.getMetrics.mockResolvedValue([metric(2024, 100)])
    mockApi.refreshCompanyData.mockRejectedValue(new Error('东财返回 502'))

    const { result } = renderHook(() => useCompanyDetail('NVDA.O'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await result.current.handleRefresh()

    await waitFor(() => expect(result.current.refreshing).toBe(false))
    expect(result.current.error).toBe('数据更新失败: 东财返回 502')
  })

  it('非 Error 类型的抛出也能转成可读文案', async () => {
    mockApi.getCompanies.mockResolvedValue([company])
    mockApi.getMetrics.mockResolvedValue([metric(2024, 100)])
    mockApi.refreshCompanyData.mockRejectedValue('字符串错误')

    const { result } = renderHook(() => useCompanyDetail('NVDA.O'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    await result.current.handleRefresh()

    await waitFor(() => expect(result.current.refreshing).toBe(false))
    expect(result.current.error).toBe('数据更新失败: 字符串错误')
  })
})
