/** 股息记录。 */
import { deleteRequest, postRequest, putRequest, request } from './client'
import type {
  Dividend,
} from './types'

export const getDividends = async (market?: string): Promise<Dividend[]> =>
  request(`/dividends${market ? `?market=${encodeURIComponent(market)}` : ''}`)

export const addDividend = async (item: {
  code: string
  name: string
  market: string
  shares: number
  dividend_per_share?: number
  pay_date?: string
  notes?: string
}): Promise<{ success: boolean; id: number }> =>
  postRequest('/dividends', item)

export const updateDividend = async (id: number, item: {
  code?: string
  name?: string
  market?: string
  shares?: number
  dividend_per_share?: number
  pay_date?: string
  notes?: string
}): Promise<{ success: boolean; id: number }> =>
  putRequest(`/dividends/${id}`, item)

export const deleteDividend = async (id: number): Promise<{ success: boolean; id: number }> =>
  deleteRequest(`/dividends/${id}`)

// ---------- Closed Positions API ----------
