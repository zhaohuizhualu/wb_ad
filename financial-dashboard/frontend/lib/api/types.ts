/**
 * 后端响应与请求体的类型定义。
 *
 * 全部集中在一个文件，而不是按资源域分散——这些类型之间存在交叉引用
 * （如 PortfolioSummary 被持仓页与 YTD 面板共用），分散会引入循环依赖，
 * 收益不抵成本。纯类型声明不需要单测，靠 tsc 保证一致性。
 */

export interface Company {
  id: number
  code: string
  name: string
  exchange?: string | null
  logo_url?: string | null
  currency?: string | null
}

export interface CoreMetric {
  year: number
  report_type: string
  revenue: number
  gross_profit: number
  net_profit: number
  gross_margin: number
  net_margin: number
  free_cash_flow: number | null
  revenue_yoy?: number | null
  gross_profit_yoy?: number | null
  net_profit_yoy?: number | null
}

/** 统一指标目录中的一项。 */
export interface MetricDefinition {
  key: string
  label: string
  description: string
  unit: 'currency' | 'percent' | '亿元'
  category: string
  scope: string
  /** true = 每家公司固定展示的标配指标；false = 可按公司加载的扩展指标。 */
  default: boolean
  /** 适用市场；空数组表示全市场通用。 */
  markets: string[]
}

export interface MetricSelectionResponse {
  code: string
  default_metrics: MetricDefinition[]
  /** 当前公司所在市场可加载的扩展指标。 */
  optional_metrics: MetricDefinition[]
  selected: string[]
}

export interface QuarterlyMetric {
  label: string
  year: number
  quarter: string
  revenue: number
  gross_profit: number
  net_profit: number
  gross_margin: number
  net_margin: number
  period_type?: 'quarter' | 'half_year'
  revenue_yoy?: number | null
  gross_profit_yoy?: number | null
  net_profit_yoy?: number | null
  revenue_qoq?: number | null
  gross_profit_qoq?: number | null
  net_profit_qoq?: number | null
}

export interface BusinessUpdateRegion {
  name: string
  yoy_min: number
  yoy_max: number
}

export interface BusinessUpdateChannel {
  name: string
  yoy_min: number
  yoy_max: number
}

export interface BusinessUpdate {
  id: number
  company_id: number
  report_year: number
  report_period: string
  announce_date: string
  title: string
  summary: string
  revenue_yoy_min: number | null
  revenue_yoy_max: number | null
  regions: BusinessUpdateRegion[]
  channels: BusinessUpdateChannel[]
  source: string
}

export interface DataRefreshResult {
  success: boolean
  message: string
  annual_records: number
  quarter_records: number
}

export interface PortfolioItem {
  id: number
  code: string
  name: string
  market: string
  shares: number
  avg_cost: number | null
  fee: number | null
  last_price: number | null
  last_price_date: string | null
  notes: string | null
}

export interface PortfolioSummary {
  markets: Record<string, {
    items: PortfolioItem[]
    total_market_value: number
    total_cost: number
    total_profit: number
    profit_rate: number | null
  }>
  grand_total: number
  grand_cost: number
  grand_profit: number
  grand_profit_rate: number | null
  exchange_rates?: {
    USD_CNY: number
    HKD_CNY: number
    updated_at: string
  }
}

export interface StockSearchResult {
  code: string
  name: string
  market_type: string
}

export interface ScreenerResult {
  code: string
  name: string
  currency: string
  year_range: string
  year_count: number
  avg_gross_margin: number | null
  avg_net_margin: number | null
  avg_revenue_yoy: number | null
  /** 全部可选条件的聚合值（均值/最新值），键与条件字段的 metric 对应 */
  metrics?: Record<string, number | null>
}

export interface ScreenerResponse {
  success: boolean
  message: string
  results: ScreenerResult[]
  total: number
}

export interface AddCompanyResult {
  success: boolean
  id: number
  code: string
  name: string
  message: string
}

// ---------- Valuation & Quality Types ----------

export interface ValuationRealtime {
  price: number | null
  name?: string
  market_cap: number | null            // 交易货币（quote_currency）
  market_cap_in_report_currency?: number | null  // 折算到财报货币的市值
  pe_ttm: number | null
  pe_static?: number | null
  pe_dynamic: number | null
  pb: number | null
  dividend_yield: number | null
}

export interface QualityMetric {
  year: number
  roe: number | null
  roic: number | null
  debt_asset_ratio: number | null
  net_cash_ratio: number | null
  cash: number | null
  interest_debt: number | null
  operating_cash: number | null
  eps: number | null
  bps: number | null
}

export interface ValuationResponse {
  code: string
  currency: string                     // 向后兼容 = report_currency
  report_currency?: string             // 财务数据货币
  quote_currency?: string              // 交易货币（价格/市值）
  realtime: ValuationRealtime
  quality: QualityMetric[]
}

export interface YtdDetail {
  code: string
  name: string
  base_price: number | null
  base_date: string | null
  current_price: number | null
  ytd: number | null
  market_value_cny: number | null
}

export interface YtdCompareResponse {
  year: number
  portfolio_ytd: number | null
  indexes: Record<string, number | null>
  details: YtdDetail[]
  generated_at: string
}

export interface LookThroughItem {
  code: string
  name: string
  market?: string
  shares?: number
  ownership_pct: number | null
  latest_year?: number
  net_profit?: number | null
  my_profit: number | null
  net_profit_yoy?: number | null
  price?: number | null
  price_ytd: number | null
  currency?: string
  pe_ttm?: number | null
  years_of_data?: number
  error?: string
}

export interface LookThroughResponse {
  items: LookThroughItem[]
  generated_at: string
}

// ---------- Decision Log Types ----------

export interface DecisionLog {
  id: number
  code: string
  name: string
  action: string
  log_date: string
  thesis: string | null
  valuation: string | null
  sell_condition: string | null
  review: string | null
  created_at?: string
  updated_at?: string
}

// ---------- Dividend Types ----------

export interface Dividend {
  id: number
  code: string
  name: string
  market: string
  shares: number
  dividend_per_share: number | null
  pay_date: string | null
  notes: string | null
  total: number | null  // 自动计算：shares × dividend_per_share
}

// ---------- Closed Positions Types ----------

export interface ClosedStock {
  id: number
  code: string
  name: string
  market: string
  buy_date: string | null
  sell_date: string | null
  shares: number
  buy_price: number | null
  sell_price: number | null
  fee: number | null
  notes: string | null
  // auto-calculated
  buy_total: number | null
  sell_total: number | null
  profit: number | null
  profit_rate: number | null
  holding_days: number | null
  annualized: number | null
}

export interface ClosedOption {
  id: number
  underlying_code: string
  contract_code: string
  market: string
  option_type: string | null
  direction: string | null
  strike_price: number | null
  open_date: string | null
  close_date: string | null
  contracts: number
  multiplier: number
  open_premium: number | null
  close_premium: number | null
  fee: number | null
  notes: string | null
  // auto-calculated
  open_total: number | null
  close_total: number | null
  net_premium: number | null
  margin: number | null
  profit_rate: number | null
  holding_days: number | null
  annualized: number | null
}

// ---------- Account Profit Types ----------

export interface AccountProfit {
  id: number
  year: number
  account: string
  profit: number
  currency: 'CNY' | 'USD' | 'HKD'
  notes: string | null
  /** 自动计算：profit × 当时汇率折算的人民币金额；汇率缺失时为 null */
  profit_cny: number | null
}

export interface AccountProfitListResponse {
  items: AccountProfit[]
  /** 全部记录折算人民币后的合计 */
  total_cny: number
  rates: { CNY: number; USD: number; HKD: number }
}

// ---------- Dividend Yield History Types ----------

export interface DividendYearPoint {
  year: number
  dividend: number
  year_end_close: number | null
  yield_pct: number | null
  /** 当年分红总额，单位亿元（每股派息 × 当年总股本，只计实施分配）。 */
  total_amount: number
}

export interface DividendYieldResponse {
  code: string
  supported: boolean
  series: DividendYearPoint[]
}

// ---------- 金融资讯 Types ----------

export interface NewsSource {
  id: number
  name: string
  kind: string
  rss_url: string | null
  enabled: boolean
  last_fetched_at: string | null
  created_at: string | null
}

export interface NewsItem {
  id: number
  source_id: number
  title: string
  url: string | null
  summary: string | null
  published_at: string | null
  fetched_at: string | null
  /** 前端由来源表关联补全，便于按类型筛选与展示来源名。 */
  source_name?: string
  source_kind?: string
}

export interface NewsRefreshResult {
  inserted: number
  sources: number
}

export interface NewsStatus {
  /** 服务器是否已配置 SERPER_API_KEY（人物/关键词来源依赖全网搜索）。 */
  search_enabled: boolean
  item_count: number
  last_fetched_at: string | null
}

export interface InvestmentNote {
  id: number
  code: string | null
  name: string | null
  title: string
  content: string
  created_at: string | null
  updated_at: string | null
}

export interface BlogPost {
  slug: string
  title: string
  date: string
  url: string
}
