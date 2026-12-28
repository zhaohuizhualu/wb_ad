/** 全站财务分析 API：指标候选目录、跨公司指标详情与刷新。 */
import { request, postRequest } from './client'

export interface MetricCoverage {
  companies: number
  latest_year: number | null
}

export interface AnalysisMetricDefinition {
  key: string
  label: string
  aliases: string[]
  description: string
  plain?: string
  formula: string
  unit: string
  category: string
  markets: string[]
  status: 'ready' | 'planned'
  source: string
  reason: string
  coverage: MetricCoverage
}

export interface GuideGroup {
  name: string
  desc: string
  keys: string[]
  total: number
  ready: number
}

export interface CategoryGuide {
  order: number
  category: string
  title: string
  question: string
  intro: string
  tip: string
  groups: GuideGroup[]
  total: number
  ready: number
  planned: number
}

export interface AnalysisCatalogResponse {
  summary: {
    total: number
    ready: number
    planned: number
    categories: string[]
  }
  guides?: CategoryGuide[]
  metrics: AnalysisMetricDefinition[]
}

export interface MetricPoint {
  year: number
  value: number
  /** 季度/半年度视图的横轴标签，如 2024Q1 / 2024H1；年度视图省略。 */
  label?: string
}

export interface MetricSeries {
  code: string
  name: string
  market: string
  points: MetricPoint[]
  latest_year: number
  latest: number
}

export interface MetricDetailResponse {
  metric: AnalysisMetricDefinition
  unit: string
  series: MetricSeries[]
}

export interface CompanyMetricItem {
  key: string
  label: string
  category: string
  unit: string
  formula: string
  points: MetricPoint[]
  latest_year: number
  latest: number
  /** 季度视图的披露粒度：quarter 或 half_year。 */
  period_type?: string
}

export interface CompanyMetricsResponse {
  code: string
  name: string
  metrics: CompanyMetricItem[]
}

export interface AnalysisRefreshResponse {
  companies: number
  values: number
  failed: string[]
}

/** 全站候选指标目录（可带服务端查询参数）。 */
export const getAnalysisCatalog = (params?: {
  q?: string
  category?: string
  status?: string
  market?: string
}) => {
  const search = new URLSearchParams()
  if (params?.q) search.set('q', params.q)
  if (params?.category) search.set('category', params.category)
  if (params?.status) search.set('status', params.status)
  if (params?.market) search.set('market', params.market)
  const query = search.toString()
  return request<AnalysisCatalogResponse>(`/analysis/catalog${query ? `?${query}` : ''}`)
}

/** 某指标的跨公司对比与历年序列。 */
export const getAnalysisMetric = (key: string, code?: string) =>
  request<MetricDetailResponse>(
    `/analysis/metric/${encodeURIComponent(key)}${code ? `?code=${encodeURIComponent(code)}` : ''}`
  )

/** 某公司全部可用指标；period=quarterly 返回季度/半年度序列。 */
export const getAnalysisCompany = (
  code: string,
  period: 'annual' | 'quarterly' = 'annual'
) =>
  request<CompanyMetricsResponse>(
    `/analysis/company/${encodeURIComponent(code)}?period=${period}`
  )

/** 刷新全站（或指定公司）指标值。 */
export const refreshAnalysisMetrics = (code?: string) =>
  postRequest<AnalysisRefreshResponse>(
    `/analysis/refresh${code ? `?code=${encodeURIComponent(code)}` : ''}`
  )
