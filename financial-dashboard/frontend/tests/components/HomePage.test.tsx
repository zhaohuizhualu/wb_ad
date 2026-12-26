import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import Home from '@/app/page'

describe('有为无畏资本首页', () => {
  it('不再重复渲染板块入口卡片，入口统一收归顶部导航', () => {
    const { container } = render(<Home />)
    expect(screen.queryByTestId('home-sections')).not.toBeInTheDocument()
    expect(container.querySelector('main')?.querySelectorAll('a')).toHaveLength(0)
  })

  it('主体包含公司介绍、投资哲学与价值观三大块', () => {
    render(<Home />)
    expect(screen.getByRole('heading', { name: '有为无畏资本', level: 1 })).toBeInTheDocument()
    expect(screen.getByTestId('firm-intro')).toBeInTheDocument()
    expect(screen.getByTestId('investment-philosophy')).toBeInTheDocument()
    expect(screen.getByTestId('core-values')).toBeInTheDocument()
    expect(screen.getByText(/不构成投资建议/)).toBeInTheDocument()
  })

  it('首页不展示个人资产数字或市场分布明细', () => {
    render(<Home />)
    expect(screen.queryByTestId('market-distribution')).not.toBeInTheDocument()
    expect(screen.queryByText('加载中...')).not.toBeInTheDocument()
    expect(screen.queryByText(/¥[\d,]+\.\d{2}/)).not.toBeInTheDocument()
  })

  it('采用蓝色系彩色视觉，并为深色模式定义对应 token', () => {
    const { container } = render(<Home />)
    expect(container.querySelector('.capital-page')).toBeInTheDocument()
    expect(container.querySelector('.capital-hero')).toBeInTheDocument()
    const css = readFileSync(resolve(process.cwd(), 'app/globals.css'), 'utf8')
    const darkBlock = css.match(/\.dark\s*\{[\s\S]*?\}/)?.[0] ?? ''
    expect(darkBlock).toContain('--capital-hero-from')
    expect(darkBlock).toContain('--capital-page-from')
  })
})
