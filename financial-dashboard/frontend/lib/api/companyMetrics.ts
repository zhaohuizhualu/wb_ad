/** 统一指标目录与公司扩展指标选择接口。 */
import { putRequest, request } from './client'
import type { MetricDefinition, MetricSelectionResponse } from './types'

export const getMetricCatalog = async (): Promise<MetricDefinition[]> =>
  request('/metric-catalog')

export const getMetricSelection = async (code: string): Promise<MetricSelectionResponse> =>
  request(`/companies/${encodeURIComponent(code)}/metric-selection`)

export const updateMetricSelection = async (
  code: string,
  selected: string[]
): Promise<MetricSelectionResponse> =>
  putRequest(`/companies/${encodeURIComponent(code)}/metric-selection`, { selected })
