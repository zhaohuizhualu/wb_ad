import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { metadata } from '@/app/layout'
import TopNav from '@/components/TopNav'
import { HOME_SECTIONS } from '@/lib/capital-home'

describe('全局导航与品牌', () => {
  it('页面标题已切换为「有为无畏资本」', () => {
    expect(metadata.title).toBe('有为无畏资本')
    expect(String(metadata.description)).toContain('有为无畏资本')
  })

  it('导航品牌指向首页，且不残留旧工作站文案', () => {
    render(<TopNav />)
    expect(screen.getByRole('link', { name: '有为无畏资本' })).toHaveAttribute('href', '/')
    expect(screen.queryByText('金融财务工作站')).not.toBeInTheDocument()
    expect(screen.queryByText('工作台')).not.toBeInTheDocument()
  })

  it('顶部导航包含六个板块入口，与首页入口同源', () => {
    render(<TopNav />)
    const nav = screen.getByRole('navigation')
    const links = within(nav).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/', ...HOME_SECTIONS.map((s) => s.href),
    ])
    for (const s of HOME_SECTIONS) {
      expect(within(nav).getByRole('link', { name: s.label })).toHaveAttribute('href', s.href)
    }
  })

  it('品牌独占最左侧，六个导航项整体靠右对齐', () => {
    render(<TopNav />)
    const nav = screen.getByRole('navigation')
    const row = nav.firstElementChild as HTMLElement
    expect(row).toHaveClass('justify-between')
    const brand = within(nav).getByRole('link', { name: '有为无畏资本' })
    expect(row.firstElementChild).toBe(brand)
    const navGroup = row.children[1] as HTMLElement
    expect(Array.from(navGroup.querySelectorAll('a')).map((a) => a.textContent)).toEqual(
      HOME_SECTIONS.map((s) => s.label),
    )
  })
})
