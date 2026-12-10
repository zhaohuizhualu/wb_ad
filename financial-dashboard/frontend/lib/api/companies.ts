/** 公司与财报数据接口。 */
import { postRequest, request } from './client'
import type {
  Company,
  CoreMetric,
  QuarterlyMetric,
  BusinessUpdate,
  DataRefreshResult,
  StockSearchResult,
  AddCompanyResult,
} from './types'

export const getMetrics = async (code: string): Promise<CoreMetric[]> =>
  request(`/metrics?code=${encodeURIComponent(code)}`)

export const getQuarterlyMetrics = async (code: string): Promise<QuarterlyMetric[]> =>
  request(`/metrics/quarterly?code=${encodeURIComponent(code)}`)

export const getCompanies = async (): Promise<Company[]> =>
  request('/companies')

export const addCompany = async (item: { code: string; name?: string }): Promise<AddCompanyResult> =>
  postRequest('/companies', item)

export const getBusinessUpdates = async (code: string): Promise<BusinessUpdate[]> =>
  request(`/business-updates?code=${encodeURIComponent(code)}`)

export const refreshCompanyData = async (code: string): Promise<DataRefreshResult> =>
  postRequest(`/data-refresh/${encodeURIComponent(code)}`)

export const stockSearch = async (query: string): Promise<StockSearchResult[]> =>
  request(`/stock-search?q=${encodeURIComponent(query)}&limit=5`)
