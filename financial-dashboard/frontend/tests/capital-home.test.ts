import { describe, it, expect } from 'vitest'
import {
  BRAND_NAME,
  BRAND_TAGLINE,
  HOME_SECTIONS,
  FIRM_INTRO,
  INVESTMENT_PHILOSOPHY,
  CORE_VALUES,
  DISCLAIMER,
  findHomeSection,
} from '../lib/capital-home'

/**
 * 有为无畏资本官网首页的内容契约。
 * 锁定品牌、顶部板块入口与主体三大块的结构，防止改动时漏掉入口或退化成旧的工作站文案。
 */
describe('有为无畏资本首页内容契约', () => {
  it('品牌名与定位语已切换为资本管理定位', () => {
    expect(BRAND_NAME).toBe('有为无畏资本')
    expect(BRAND_TAGLINE.length).toBeGreaterThan(8)
    expect(BRAND_TAGLINE).not.toContain('金融财务工作站')
  })

  it('顶部导航恰好包含六个板块入口，按个股分析→宏观分析→金融资讯→股票筛选→我的资产→我的博客排序', () => {
    expect(HOME_SECTIONS.map((s) => s.label)).toEqual([
      '个股分析', '宏观分析', '金融资讯', '股票筛选', '我的资产', '我的博客',
    ])
    expect(HOME_SECTIONS.map((s) => s.href)).toEqual([
      '/companies', '/macro', '/news', '/screener', '/portfolio', '/blog',
    ])
    for (const s of HOME_SECTIONS) {
      expect(s.desc.length).toBeGreaterThan(4)
      expect(s.href.startsWith('/')).toBe(true)
    }
  })

  it('findHomeSection 可按路径解析入口，未知路径返回 undefined', () => {
    expect(findHomeSection('/companies')?.label).toBe('个股分析')
    expect(findHomeSection('/macro')?.label).toBe('宏观分析')
    expect(findHomeSection('/portfolio')?.label).toBe('我的资产')
    expect(findHomeSection('/unknown')).toBeUndefined()
  })

  it('公司介绍包含「有为」与「无畏」的释义', () => {
    expect(FIRM_INTRO.heading).toContain('有为无畏资本')
    expect(FIRM_INTRO.paragraphs.length).toBeGreaterThanOrEqual(2)
    const text = FIRM_INTRO.paragraphs.join('')
    expect(text).toContain('有为')
    expect(text).toContain('无畏')
  })

  it('投资哲学与价值观均为非空成组内容', () => {
    expect(INVESTMENT_PHILOSOPHY.length).toBeGreaterThanOrEqual(3)
    expect(CORE_VALUES.length).toBeGreaterThanOrEqual(3)
    for (const item of [...INVESTMENT_PHILOSOPHY, ...CORE_VALUES]) {
      expect(item.title.length).toBeGreaterThan(0)
      expect(item.desc.length).toBeGreaterThan(8)
    }
  })

  it('含不构成投资建议的风险提示', () => {
    expect(DISCLAIMER).toContain('不构成投资建议')
  })
})
