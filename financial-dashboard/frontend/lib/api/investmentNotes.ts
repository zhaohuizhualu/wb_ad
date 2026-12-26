/** 投资笔记：关于个股或行业的自由文本笔记，可关联一个股票代码。 */
import { deleteRequest, postRequest, putRequest, request } from './client'
import type { InvestmentNote } from './types'

export const getInvestmentNotes = async (code?: string): Promise<InvestmentNote[]> =>
  request(`/investment-notes${code ? `?code=${encodeURIComponent(code)}` : ''}`)

export const addInvestmentNote = async (item: {
  title: string
  content: string
  code?: string | null
  name?: string | null
}): Promise<{ success: boolean; id: number }> =>
  postRequest('/investment-notes', item)

export const updateInvestmentNote = async (id: number, item: {
  title?: string
  content?: string
  code?: string | null
  name?: string | null
}): Promise<{ success: boolean; id: number }> =>
  putRequest(`/investment-notes/${id}`, item)

export const deleteInvestmentNote = async (id: number): Promise<{ success: boolean; id: number }> =>
  deleteRequest(`/investment-notes/${id}`)
