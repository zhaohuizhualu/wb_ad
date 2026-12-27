/** 新手分类导览的展示纯函数：按大类与子分组组织指标并联动筛选。 */
import { filterCatalogMetrics } from './analysis-view'
import type {
  AnalysisCatalogResponse, AnalysisMetricDefinition,
  CategoryGuide, GuideGroup,
} from './api'

export interface GuidedGroup extends GuideGroup {
  metrics: AnalysisMetricDefinition[]
}

export interface GuidedSection {
  guide: CategoryGuide
  groups: GuidedGroup[]
  total: number
  ready: number
  planned: number
}

/** 按导览顺序生成「大类 → 子分组 → 指标」视图，搜索/分类/状态联动过滤。 */
export function buildGuidedSections(
  catalog: AnalysisCatalogResponse,
  query = '',
  category = '',
  status = ''
): GuidedSection[] {
  const guides = catalog.guides || []
  if (!guides.length) return []

  const byKey = new Map(catalog.metrics.map((m) => [m.key, m]))
  const sections: GuidedSection[] = []

  for (const guide of guides) {
    if (category && guide.category !== category) continue
    const groups: GuidedGroup[] = []
    let ready = 0
    let planned = 0
    for (const group of guide.groups) {
      const metrics = filterCatalogMetrics(
        group.keys.map((key) => byKey.get(key)).filter((m): m is AnalysisMetricDefinition => Boolean(m)),
        query, '', status
      )
      if (!metrics.length) continue
      const groupReady = metrics.filter((m) => m.status === 'ready').length
      ready += groupReady
      planned += metrics.length - groupReady
      groups.push({ ...group, metrics, total: metrics.length, ready: groupReady })
    }
    if (!groups.length) continue
    sections.push({ guide, groups, total: ready + planned, ready, planned })
  }
  return sections
}
