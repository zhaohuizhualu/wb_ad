/**
 * 货币格式化统一入口。
 *
 * 货币模型（全站唯一口径，见后端 valuation.py 注释）：
 *   reportCurrency —— 财务数据货币（营收/净利/资产负债表，Company.currency）
 *   quoteCurrency  —— 交易货币（价格/市值，由上市市场决定：美股 USD、港股 HKD、A 股 CNY）
 *
 * 两者可能不同（如 PDD 财报 CNY、交易 USD）。所有展示必须明确标注
 * 使用哪一种；跨币种计算（如毛估估的净利润 vs 市值）必须使用
 * market_cap_in_report_currency（后端已折算）。
 */

export type Currency = 'CNY' | 'USD' | 'HKD'

/** 货币单位名称（用于"亿元"这类文案） */
const YI_UNITS: Record<Currency, string> = {
  CNY: '亿元',
  USD: '亿美元',
  HKD: '亿港元',
}

const CURRENCY_NAMES: Record<Currency, string> = {
  CNY: '人民币',
  USD: '美元',
  HKD: '港元',
}

const CURRENCY_SYMBOLS: Record<Currency, string> = {
  CNY: '¥',
  USD: '$',
  HKD: 'HK$',
}

export function currencyName(c?: string | null): string {
  return CURRENCY_NAMES[(c || 'CNY') as Currency] || '人民币'
}

export function currencySymbol(c?: string | null): string {
  return CURRENCY_SYMBOLS[(c || 'CNY') as Currency] || '¥'
}

/** 大额资金：自动 亿/万亿，带货币单位（如 "1,268.5 亿美元"） */
export function formatBigMoney(
  value: number | null | undefined,
  currency: string | null | undefined
): string {
  if (value === null || value === undefined) return '-'
  const unit = YI_UNITS[(currency || 'CNY') as Currency] || '亿元'
  const abs = Math.abs(value)
  if (abs >= 1e12) return (value / 1e12).toFixed(2) + ' 万亿' + unit.slice(1)
  if (abs >= 1e8) return (value / 1e8).toLocaleString('zh-CN', { maximumFractionDigits: 1 }) + ' ' + unit
  if (abs >= 1e4) return (value / 1e4).toFixed(1) + ' 万' + unit.slice(1)
  return value.toFixed(2)
}

/**
 * 币种不同的两个货币标注辅助：同币种返回一个名字，
 * 不同币种返回 "美元 / 人民币" 提示需要折算。
 */
export function dualCurrencyLabel(
  reportCurrency?: string | null,
  quoteCurrency?: string | null
): string {
  const r = reportCurrency || 'CNY'
  const q = quoteCurrency || 'CNY'
  if (r === q) return currencyName(r)
  return `${currencyName(q)}（市值）/ ${currencyName(r)}（财务）`
}
