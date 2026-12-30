/**
 * API 层统一出口。
 *
 * 所有调用方保持 `import { ... } from "@/lib/api"` 不变——
 * 内部按资源域拆成 7 个模块，这里只做 re-export。
 * 这样拆分对 30 多处调用点零影响，也不会产生循环依赖。
 */

export { getMetrics, getQuarterlyMetrics, getCompanies, addCompany, getBusinessUpdates, refreshCompanyData, stockSearch } from './companies'
export { getMetricCatalog, getMetricSelection, updateMetricSelection } from './companyMetrics'
export { getPortfolio, addPortfolioItem, updatePortfolioItem, deletePortfolioItem, refreshPortfolioPrices, getPortfolioSummary } from './portfolio'
export { getValuation, getYtdCompare, getLookThrough, getDividendYieldHistory } from './valuation'
export { getDecisionLogs, addDecisionLog, updateDecisionLog, deleteDecisionLog } from './decisionLogs'
export { getDividends, addDividend, updateDividend, deleteDividend } from './dividends'
export { getAccountProfits, addAccountProfit, updateAccountProfit, deleteAccountProfit } from './accountProfits'
export { getClosedStocks, addClosedStock, updateClosedStock, deleteClosedStock, getClosedOptions, addClosedOption, updateClosedOption, deleteClosedOption } from './closed'
export { screenStocks } from './screener'
export {
  getNewsSources, addNewsSource, updateNewsSource, deleteNewsSource,
  getNewsItems, getNewsStatus, refreshNews, joinNewsItems, getBlogPosts,
} from './news'
export {
  getInvestmentNotes, addInvestmentNote, updateInvestmentNote, deleteInvestmentNote,
} from './investmentNotes'
export { getBuffettIndicator, refreshBuffettIndicator } from './macro'
export type { BuffettPoint, BuffettMarket, BuffettResponse } from './macro'
export {
  getAnalysisCatalog, getAnalysisMetric, getAnalysisCompany, refreshAnalysisMetrics,
} from './analysis'
export type {
  MetricCoverage, AnalysisMetricDefinition, AnalysisCatalogResponse,
  GuideGroup, CategoryGuide,
  MetricPoint, MetricSeries, MetricDetailResponse,
  CompanyMetricItem, CompanyMetricsResponse, AnalysisRefreshResponse,
} from './analysis'
export * from './types'
