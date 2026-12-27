/** 新手分类导览的展示纯函数口径。 */
import { describe, it, expect } from 'vitest'
import { buildGuidedSections } from '@/lib/analysis-guides'
import { filterCatalogMetrics } from '@/lib/analysis-view'
import type {
  AnalysisCatalogResponse, AnalysisMetricDefinition, CategoryGuide,
} from '@/lib/api'

const metric = (
  key: string, label: string, category: string,
  extra: Partial<AnalysisMetricDefinition> = {}
): AnalysisMetricDefinition => ({
  key, label, aliases: [], description: '专业定义', formula: '公式',
  plain: '大白话解读', unit: 'percent', category, markets: [],
  status: 'ready', source: '东财', reason: '',
  coverage: { companies: 3, latest_year: 2025 },
  ...extra,
})

const guides: CategoryGuide[] = [
  {
    order: 1, category: '盈利', title: '赚钱能力强不强',
    question: '每做 100 元生意能留下多少？', intro: '利润率看生意赚不赚。',
    tip: '留意杠杆', total: 2, ready: 1, planned: 1,
    groups: [
      { name: '利润率', desc: '每元收入留下多少', keys: ['roe', 'roic'], total: 2, ready: 1 },
    ],
  },
  {
    order: 2, category: '估值', title: '现在贵不贵',
    question: '买入是便宜还是贵？', intro: '看市值相对盈利的倍数。',
    tip: '与历史比', total: 1, ready: 1, planned: 0,
    groups: [
      { name: '常用倍数', desc: '市盈率与市净率', keys: ['pe_ttm'], total: 1, ready: 1 },
    ],
  },
]

const catalog: AnalysisCatalogResponse = {
  summary: { total: 3, ready: 2, planned: 1, categories: ['盈利', '估值'] },
  guides,
  metrics: [
    metric('roe', '净资产收益率', '盈利', { plain: '股东每投 100 元一年赚回多少' }),
    metric('roic', '投入资本回报率', '盈利', { status: 'planned', plain: '股东和债主投的钱的回报' }),
    metric('pe_ttm', '市盈率 TTM', '估值', { plain: '多少年利润才抵得上市值' }),
  ],
}

describe('buildGuidedSections', () => {
  it('按导览顺序把指标组织成大类与子分组，并附上白话解读', () => {
    const sections = buildGuidedSections(catalog)
    expect(sections.map((s) => s.guide.category)).toEqual(['盈利', '估值'])
    expect(sections[0].groups[0].name).toBe('利润率')
    expect(sections[0].groups[0].desc).toBe('每元收入留下多少')
    expect(sections[0].groups[0].metrics.map((m) => m.key)).toEqual(['roe', 'roic'])
    expect(sections[0].groups[0].metrics[0].plain).toContain('股东每投 100 元')
    expect(sections[0].total).toBe(2)
    expect(sections[0].ready).toBe(1)
  })

  it('按分类、状态与口语关键词过滤，空分类与空分组不展示', () => {
    expect(buildGuidedSections(catalog, 'ROE').map((s) => s.guide.category)).toEqual(['盈利'])
    expect(buildGuidedSections(catalog, '', '', 'planned')[0].groups[0].metrics.map((m) => m.key))
      .toEqual(['roic'])
    expect(buildGuidedSections(catalog, '估值', '', 'planned')).toEqual([])

    // 口语词命中白话解读
    const byPlain = buildGuidedSections(catalog, '多少年利润')
    expect(byPlain.map((s) => s.guide.category)).toEqual(['估值'])
    expect(byPlain[0].groups[0].metrics.map((m) => m.key)).toEqual(['pe_ttm'])
    expect(buildGuidedSections(catalog, '不存在的词')).toEqual([])
  })
})

describe('filterCatalogMetrics 支持白话解读搜索', () => {
  it('口语词可命中 plain 字段', () => {
    expect(filterCatalogMetrics(catalog.metrics, '股东每投 100 元').map((m) => m.key))
      .toEqual(['roe'])
  })
})
