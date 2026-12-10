/** 已清仓的股票与期权。 */
import { deleteRequest, postRequest, putRequest, request } from './client'
import type {
  ClosedStock,
  ClosedOption,
} from './types'

export const getClosedStocks = async (market?: string): Promise<ClosedStock[]> =>
  request(`/closed-stocks${market ? `?market=${encodeURIComponent(market)}` : ''}`)

export const addClosedStock = async (item: {
  code: string
  name: string
  market: string
  buy_date?: string
  sell_date?: string
  shares: number
  buy_price?: number
  sell_price?: number
  fee?: number
  notes?: string
}): Promise<{ success: boolean; id: number }> =>
  postRequest('/closed-stocks', item)

export const updateClosedStock = async (id: number, item: {
  code?: string
  name?: string
  market?: string
  buy_date?: string
  sell_date?: string
  shares?: number
  buy_price?: number
  sell_price?: number
  fee?: number
  notes?: string
}): Promise<{ success: boolean; id: number }> =>
  putRequest(`/closed-stocks/${id}`, item)

export const deleteClosedStock = async (id: number): Promise<{ success: boolean; id: number }> =>
  deleteRequest(`/closed-stocks/${id}`)

export const getClosedOptions = async (market?: string): Promise<ClosedOption[]> =>
  request(`/closed-options${market ? `?market=${encodeURIComponent(market)}` : ''}`)

export const addClosedOption = async (item: {
  underlying_code: string
  contract_code: string
  market: string
  option_type?: string
  direction?: string
  strike_price?: number
  open_date?: string
  close_date?: string
  contracts: number
  multiplier?: number
  open_premium?: number
  close_premium?: number
  fee?: number
  notes?: string
}): Promise<{ success: boolean; id: number }> =>
  postRequest('/closed-options', item)

export const updateClosedOption = async (id: number, item: {
  underlying_code?: string
  contract_code?: string
  market?: string
  option_type?: string
  direction?: string
  strike_price?: number
  open_date?: string
  close_date?: string
  contracts?: number
  multiplier?: number
  open_premium?: number
  close_premium?: number
  fee?: number
  notes?: string
}): Promise<{ success: boolean; id: number }> =>
  putRequest(`/closed-options/${id}`, item)

export const deleteClosedOption = async (id: number): Promise<{ success: boolean; id: number }> =>
  deleteRequest(`/closed-options/${id}`)
