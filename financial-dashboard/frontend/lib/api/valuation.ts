/** 估值快照、YTD 对比与穿透持仓。 */
import { request } from './client'
import type {
  ValuationResponse,
  YtdCompareResponse,
  LookThroughResponse,
  DividendYieldResponse,
} from './types'

export const getValuation = async (code: string): Promise<ValuationResponse> =>
  request(`/valuation?code=${encodeURIComponent(code)}`)

export const getDividendYieldHistory = async (
  code: string
): Promise<DividendYieldResponse> =>
  request(`/dividend-yield-history?code=${encodeURIComponent(code)}`)

export const getYtdCompare = async (): Promise<YtdCompareResponse> =>
  request('/portfolio/ytd-compare')

export const getLookThrough = async (): Promise<LookThroughResponse> =>
  request('/portfolio/look-through')
