import { describe, it, expect } from 'vitest'
import {
  PORTFOLIO_TABS, DEFAULT_PORTFOLIO_TAB, resolvePortfolioTab, tabHash,
} from '../lib/portfolio-tabs'

describe('portfolio-tabs 标签定义与 hash 解析', () => {
  it('标签顺序固定：总览/持仓/清仓/股息/分析/笔记', () => {
    expect(PORTFOLIO_TABS.map((t) => t.key)).toEqual([
      'overview', 'holdings', 'closed', 'dividends', 'analysis', 'notes',
    ])
    expect(PORTFOLIO_TABS.map((t) => t.label)).toEqual([
      '总览', '持仓', '清仓', '股息', '分析', '笔记',
    ])
  })

  it('合法 hash 解析为对应标签，忽略 # 与大小写', () => {
    expect(resolvePortfolioTab('#notes')).toBe('notes')
    expect(resolvePortfolioTab('#HOLDINGS')).toBe('holdings')
    expect(resolvePortfolioTab('analysis')).toBe('analysis')
  })

  it('空值或未知 hash 回退到总览', () => {
    expect(resolvePortfolioTab('')).toBe(DEFAULT_PORTFOLIO_TAB)
    expect(resolvePortfolioTab('#')).toBe('overview')
    expect(resolvePortfolioTab('#unknown')).toBe('overview')
  })

  it('tabHash 生成带 # 的锚点', () => {
    expect(tabHash('dividends')).toBe('#dividends')
  })
})
