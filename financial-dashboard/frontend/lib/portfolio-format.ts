/**
 * 持仓页专用格式化与派生计算（纯函数）。
 *
 * 注意：这里的 formatNumber / formatCurrency 与 lib/format.ts 中的同名函数
 * **实现不同**——本文件用 Intl.NumberFormat('en-US') 固定小数位并始终带千分位，
 * lib/format.ts 用 toLocaleString('zh-CN') 且不补零。持仓页的表格依赖前者
 * 的对齐效果，故不能合并；两者都有测试守着各自的契约。
 *
 * 从 app/portfolio/page.tsx 抽出，行为逐字保留（见 R7）。
 */
import type { PortfolioItem, PortfolioSummary, ClosedStock, ClosedOption } from '@/lib/api'

export const MARKET_OPTIONS = ['A股', '港股', '美股']

/** 千位分隔符格式化（固定小数位） */
export function formatNumber(value: number | null, decimals = 2): string {
  if (value === null || value === undefined) return '-'
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

/** 持仓数量格式化（整数千位分隔） */
export function formatShares(value: number | null): string {
  if (value === null || value === undefined) return '-'
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value)
}

/** 金额格式化（带千位分隔的亿/万/元，负数保留前置负号并缩写） */
export function formatCurrency(value: number | null, prefix = '¥'): string {
  if (value === null || value === undefined) return '-'
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 100000000) return sign + prefix + formatNumber(abs / 100000000, 2) + '亿'
  if (abs >= 10000) return sign + prefix + formatNumber(abs / 10000, 2) + '万'
  return sign + prefix + formatNumber(abs, 2)
}

export function profitColor(rate: number | null): string {
  if (rate === null || rate === undefined) return 'text-gray-500'
  return rate >= 0 ? 'text-red-600' : 'text-green-600'
}

/** 计算单个标的市值（原始货币，未换算） */
export function calcMarketValue(item: PortfolioItem): number | null {
  if (item.last_price !== null && item.shares !== null) {
    return item.last_price * item.shares
  }
  return null
}

/** 根据市场获取汇率（转换为人民币） */
export function getMarketRate(market: string, summary: PortfolioSummary | null): number {
  if (!summary?.exchange_rates) return 1.0
  if (market === '港股') return summary.exchange_rates.HKD_CNY || 1.0
  if (market === '美股') return summary.exchange_rates.USD_CNY || 1.0
  return 1.0
}

/** 根据市场获取货币符号 */
export function getMarketCurrency(market: string): string {
  if (market === '港股') return 'HK$'
  if (market === '美股') return 'US$'
  return '¥'
}

/** 根据市场格式化原始货币金额（不换算人民币） */
export function formatNativeCurrency(value: number | null, _market: string): string {
  if (value === null || value === undefined) return '-'
  return formatNumber(value, 2)
}

export function round2(v: number): number { return Math.round(v * 100) / 100 }
