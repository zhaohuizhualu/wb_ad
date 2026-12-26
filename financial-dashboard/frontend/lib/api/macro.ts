import { request, postRequest } from './client'

export interface BuffettPoint {
  year: number
  market_cap: number
  gdp: number
  ratio: number | null
}

export interface BuffettMarket {
  key: string
  label: string
  desc: string
  points: BuffettPoint[]
  latest: BuffettPoint | null
}

export interface BuffettResponse {
  source: string
  source_url: string
  indicators: Record<string, string>
  unit: string
  last_updated?: string | null
  fetched_at?: string | null
  markets: BuffettMarket[]
}

/** 获取美国 / 中国 / 全球历年市值、GDP 与巴菲特指数。 */
export const getBuffettIndicator = () => request<BuffettResponse>('/macro/buffett')

/** 从世界银行在线刷新年度快照。 */
export const refreshBuffettIndicator = () => postRequest<BuffettResponse>('/macro/buffett/refresh')
