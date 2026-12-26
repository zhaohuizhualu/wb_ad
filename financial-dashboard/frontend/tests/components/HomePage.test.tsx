import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import Home from '@/app/page'
import { HOME_SECTIONS } from '@/lib/capital-home'

describe('有为无畏资本首页', () => {
  it('顶部第一行渲染五个板块入口，路径与文案一致', () => {
    render(<Home />)
    const bar = screen.getByTestId('home-sections')
    const links = within(bar).getAllByRole('link')
    expect(links).toHaveLength(5)
    HOME_SECTIONS.forEach((section, i) => {
      expect(links[i]).toHaveAttribute('href', section.href)
      expect(links[i]).toHaveTextContent(section.label)
    })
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
})
