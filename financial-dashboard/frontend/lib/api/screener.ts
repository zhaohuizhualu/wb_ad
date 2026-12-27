/** 选股器。 */
import { API_BASE_URL } from './client'
import type {
  ScreenerResponse,
} from './types'

export interface ScreenerParams {
  market: string
  start_year: number
  end_year?: number
  /** 其余键为可选条件阈值参数（如 gross_margin_min、roe_min），与后端同名 */
  [key: string]: string | number | undefined
}

export const screenStocks = async (params: ScreenerParams): Promise<ScreenerResponse> => {
  const query = new URLSearchParams()
  query.set('market', params.market)
  query.set('start_year', String(params.start_year))
  // 用存在性判断而非真值判断：数字 0 是合法阈值（毛利率 ≥0），
  // 用 if (value) 会因 0 为 falsy 而丢弃，而字符串 '0' 又会被下发——
  // 同一意图因类型不同行为不一致（ADR 0006 缺陷 4）。
  for (const [key, value] of Object.entries(params)) {
    if (key === 'market' || key === 'start_year') continue
    if (value !== undefined && value !== '') query.set(key, String(value))
  }

  // A-share fetches full market data (5000+ stocks x N years), can take several minutes
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 5 * 60 * 1000) // 5 min timeout

  try {
    const response = await fetch(`${API_BASE_URL}/screener?${query.toString()}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
    clearTimeout(timeoutId)
    if (!response.ok) {
      throw new Error(`请求失败: ${response.status}`)
    }
    return (await response.json()) as ScreenerResponse
  } catch (err: any) {
    clearTimeout(timeoutId)
    if (err.name === 'AbortError') {
      throw new Error('请求超时（超过5分钟），请缩小年份范围后重试')
    }
    throw err
  }
}
