/** 账户年度收益（手动录入）。 */
import { deleteRequest, postRequest, putRequest, request } from './client'
import type {
  AccountProfit,
  AccountProfitListResponse,
} from './types'

export const getAccountProfits = async (year?: number): Promise<AccountProfitListResponse> =>
  request(`/account-profits${year ? `?year=${year}` : ''}`)

export const addAccountProfit = async (item: {
  year: number
  account: string
  profit: number
  currency?: string
  notes?: string
}): Promise<{ success: boolean; id: number }> =>
  postRequest('/account-profits', item)

export const updateAccountProfit = async (id: number, item: {
  year?: number
  account?: string
  profit?: number
  currency?: string
  notes?: string
}): Promise<{ success: boolean; id: number }> =>
  putRequest(`/account-profits/${id}`, item)

export const deleteAccountProfit = async (id: number): Promise<{ success: boolean; id: number }> =>
  deleteRequest(`/account-profits/${id}`)
