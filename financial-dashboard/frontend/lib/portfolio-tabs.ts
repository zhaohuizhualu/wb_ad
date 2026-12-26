/**
 * 资产页标签定义与 hash 解析（纯函数）。
 *
 * 标签状态同步到 location.hash（#overview / #holdings …），
 * 刷新或从手机分享链接打开时仍停留在同一标签。
 */
export const PORTFOLIO_TABS = [
  { key: 'overview', label: '总览' },
  { key: 'holdings', label: '持仓' },
  { key: 'closed', label: '清仓' },
  { key: 'dividends', label: '股息' },
  { key: 'analysis', label: '分析' },
  { key: 'notes', label: '笔记' },
] as const

export type PortfolioTabKey = (typeof PORTFOLIO_TABS)[number]['key']

export const DEFAULT_PORTFOLIO_TAB: PortfolioTabKey = 'overview'

/** 从 location.hash（如 '#notes' 或 'notes'）解析标签；未知值回退到总览。 */
export function resolvePortfolioTab(hash: string): PortfolioTabKey {
  const key = (hash || '').replace(/^#/, '').trim().toLowerCase()
  const found = PORTFOLIO_TABS.find((t) => t.key === key)
  return found ? found.key : DEFAULT_PORTFOLIO_TAB
}

export function tabHash(key: PortfolioTabKey): string {
  return `#${key}`
}
