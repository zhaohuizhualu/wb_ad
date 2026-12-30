import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as api from '@/lib/api'

/**
 * API 层的契约测试。
 *
 * 拆成 7 个模块 + 1 个桶文件之后，最大的风险不是逻辑错，而是**漏导出**——
 * 某个函数被 moved 到新文件却忘了加进 index.ts，调用方在运行时报
 * "is not a function"，而 tsc 只在用到的地方才报错。这里集中断言一次。
 *
 * 第二类风险是 URL 拼接：查询参数的编码、可选参数是否带 `?`、
 * 以及「值为 0 时会不会被当成空值丢掉」。
 */

const FUNCTION_NAMES = [
  // companies
  'getMetrics',
  'getQuarterlyMetrics',
  'getCompanies',
  'addCompany',
  'getBusinessUpdates',
  'refreshCompanyData',
  'stockSearch',
  // metric catalog
  'getMetricCatalog',
  'getMetricSelection',
  'updateMetricSelection',
  // portfolio
  'getPortfolio',
  'addPortfolioItem',
  'updatePortfolioItem',
  'deletePortfolioItem',
  'refreshPortfolioPrices',
  'getPortfolioSummary',
  // valuation
  'getValuation',
  'getDividendYieldHistory',
  'getYtdCompare',
  'getLookThrough',
  // decision logs
  'getDecisionLogs',
  'addDecisionLog',
  'updateDecisionLog',
  'deleteDecisionLog',
  // dividends
  'getDividends',
  'addDividend',
  'updateDividend',
  'deleteDividend',
  // account profits
  'getAccountProfits',
  'addAccountProfit',
  'updateAccountProfit',
  'deleteAccountProfit',
  // closed
  'getClosedStocks',
  'addClosedStock',
  'updateClosedStock',
  'deleteClosedStock',
  'getClosedOptions',
  'addClosedOption',
  'updateClosedOption',
  'deleteClosedOption',
  // screener
  'screenStocks',
  // news
  'getNewsSources',
  'addNewsSource',
  'updateNewsSource',
  'deleteNewsSource',
  'getNewsItems',
  'getNewsStatus',
  'refreshNews',
  'joinNewsItems',
  'getBlogPosts',
  // investment notes
  'getInvestmentNotes',
  'addInvestmentNote',
  'updateInvestmentNote',
  'deleteInvestmentNote',
  // macro
  'getBuffettIndicator',
  'refreshBuffettIndicator',
  // full-site analysis
  'getAnalysisCatalog',
  'getAnalysisMetric',
  'getAnalysisCompany',
  'refreshAnalysisMetrics',
]

describe('桶文件导出完整性', () => {
  it.each(FUNCTION_NAMES)('%s 是可调用的函数', (name) => {
    expect(typeof (api as Record<string, unknown>)[name]).toBe('function')
  })

  it('导出数量与清单一致，新增接口必须显式登记', () => {
    const actual = Object.keys(api).filter(
      (k) => typeof (api as Record<string, unknown>)[k] === 'function'
    )
    expect(actual.sort()).toEqual([...FUNCTION_NAMES].sort())
  })
})

describe('请求基座', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const ok = (body: unknown) =>
    Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as Response)

  it('GET 请求带 no-store，避免 Next 缓存财务数据', async () => {
    fetchMock.mockReturnValue(ok([]))
    await api.getCompanies()

    expect(fetchMock).toHaveBeenCalledWith('/api/companies', { cache: 'no-store' })
  })

  it('非 2xx 抛出带状态码与路径的错误', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 } as Response)

    await expect(api.getCompanies()).rejects.toThrow('请求失败: 500 /companies')
  })

  it('POST 带 JSON Content-Type 并序列化 body', async () => {
    fetchMock.mockReturnValue(ok({ success: true, id: 1 }))
    await api.addCompany({ code: 'NVDA.O', name: '英伟达' })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/companies')
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual({ code: 'NVDA.O', name: '英伟达' })
  })

  it('DELETE 只带 method，不带 body', async () => {
    fetchMock.mockReturnValue(ok({ success: true, id: 3 }))
    await api.deletePortfolioItem(3)

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/portfolio/3')
    expect(init).toEqual({ method: 'DELETE' })
  })
})

describe('URL 拼接', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchMock = vi.fn().mockReturnValue(
      Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response)
    )
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const calledUrl = () => fetchMock.mock.calls[0][0] as string

  it('股票代码中的点与中文被编码', async () => {
    await api.getMetrics('NVDA.O')
    expect(calledUrl()).toBe('/api/metrics?code=NVDA.O')
  })

  it('带斜杠的市场代码被编码（港股 00700.HK 不会，但代码里可能有 /）', async () => {
    await api.getMetrics('A/B')
    expect(calledUrl()).toBe('/api/metrics?code=A%2FB')
  })

  it('可选 code 为空时不追加问号', async () => {
    await api.getDecisionLogs()
    expect(calledUrl()).toBe('/api/decision-logs')
  })

  it('可选 code 有值时正确拼接', async () => {
    await api.getDecisionLogs('NVDA.O')
    expect(calledUrl()).toBe('/api/decision-logs?code=NVDA.O')
  })

  it('指标配置接口按公司代码编码路径', async () => {
    await api.getMetricSelection('600519.SH')
    expect(calledUrl()).toBe('/api/companies/600519.SH/metric-selection')
  })

  it('PUT 指标选择带 selected 数组', async () => {
    fetchMock.mockReturnValue(
      Promise.resolve({ ok: true, json: () => Promise.resolve({ selected: ['dividend_yield'] }) } as Response)
    )
    await api.updateMetricSelection('600519.SH', ['dividend_yield'])
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/companies/600519.SH/metric-selection')
    expect(init.method).toBe('PUT')
    expect(init.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body)).toEqual({ selected: ['dividend_yield'] })
  })

  it('stockSearch 固定 limit=5', async () => {
    await api.stockSearch('茅台')
    expect(calledUrl()).toBe('/api/stock-search?q=%E8%8C%85%E5%8F%B0&limit=5')
  })

  it('选股器按参数顺序构造 query', async () => {
    await api.screenStocks({ market: '美股', start_year: 2024, end_year: 2025 })
    expect(calledUrl()).toBe(
      '/api/screener?market=%E7%BE%8E%E8%82%A1&start_year=2024&end_year=2025'
    )
  })

  // 修复 ADR 0006 缺陷 4：用存在性判断代替真值判断，
  // 数字 0 与字符串 '0' 都应下发，不再因类型不同而行为不一致。
  it('筛选阈值为数字 0 时正常下发（修复 ADR 0006 缺陷 4）', async () => {
    await api.screenStocks({
      market: '美股',
      start_year: 2024,
      gross_margin_min: 0,
    })
    expect(calledUrl()).toBe(
      '/api/screener?market=%E7%BE%8E%E8%82%A1&start_year=2024&gross_margin_min=0'
    )
  })

  it('筛选阈值为字符串 "0" 时同样下发（两种类型行为一致）', async () => {
    await api.screenStocks({
      market: '美股',
      start_year: 2024,
      net_margin_min: '0',
    })
    expect(calledUrl()).toBe(
      '/api/screener?market=%E7%BE%8E%E8%82%A1&start_year=2024&net_margin_min=0'
    )
  })

  it('阈值为 undefined 或空字符串时不下发（空=不限）', async () => {
    await api.screenStocks({
      market: '美股',
      start_year: 2024,
      gross_margin_min: '',
      net_margin_min: undefined,
    })
    expect(calledUrl()).toBe('/api/screener?market=%E7%BE%8E%E8%82%A1&start_year=2024')
  })
})
