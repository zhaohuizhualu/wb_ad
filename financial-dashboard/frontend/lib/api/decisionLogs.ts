/** 投资决策日志。 */
import { deleteRequest, postRequest, putRequest, request } from './client'
import type {
  DecisionLog,
} from './types'

export const getDecisionLogs = async (code?: string): Promise<DecisionLog[]> =>
  request(`/decision-logs${code ? `?code=${encodeURIComponent(code)}` : ''}`)

export const addDecisionLog = async (item: {
  code: string
  name: string
  action?: string
  log_date: string
  thesis?: string
  valuation?: string
  sell_condition?: string
  review?: string
}): Promise<{ success: boolean; id: number }> =>
  postRequest('/decision-logs', item)

export const updateDecisionLog = async (id: number, item: {
  action?: string
  log_date?: string
  thesis?: string
  valuation?: string
  sell_condition?: string
  review?: string
}): Promise<{ success: boolean; id: number }> =>
  putRequest(`/decision-logs/${id}`, item)

export const deleteDecisionLog = async (id: number): Promise<{ success: boolean; id: number }> =>
  deleteRequest(`/decision-logs/${id}`)

// ---------- Dividends API ----------
