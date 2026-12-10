/** 持仓接口（含汇率汇总）。 */
import { deleteRequest, postRequest, putRequest, request } from './client'
import type {
  PortfolioItem,
  PortfolioSummary,
} from './types'

export const getPortfolio = async (): Promise<PortfolioItem[]> =>
  request('/portfolio')

export const addPortfolioItem = async (item: {
  code: string
  name: string
  market: string
  shares: number
  avg_cost?: number
  fee?: number
  notes?: string
}): Promise<PortfolioItem> =>
  postRequest('/portfolio', item)

export const updatePortfolioItem = async (id: number, item: {
  shares?: number
  avg_cost?: number
  fee?: number
  notes?: string
}): Promise<{ success: boolean; id: number }> =>
  putRequest(`/portfolio/${id}`, item)

export const deletePortfolioItem = async (id: number): Promise<{ success: boolean; id: number }> =>
  deleteRequest(`/portfolio/${id}`)

export const refreshPortfolioPrices = async (): Promise<{ success: boolean; updated_count: number }> =>
  postRequest('/portfolio/refresh-prices')

export const getPortfolioSummary = async (): Promise<PortfolioSummary> =>
  request('/portfolio/summary')

// ---------- Valuation / Look-through / Decision Logs API ----------
