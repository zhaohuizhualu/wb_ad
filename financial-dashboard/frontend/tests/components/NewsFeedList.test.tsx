import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import NewsFeedList from '@/components/news/NewsFeedList'
import type { NewsItem } from '@/lib/api'

const items: NewsItem[] = [
  {
    id: 1, source_id: 1, title: '人物最新访谈', url: 'https://a.com/1',
    summary: '谈利率', published_at: '', fetched_at: null,
    source_name: '某经济学家', source_kind: '人物',
  },
  {
    id: 2, source_id: 2, title: '播客新一期', url: 'https://b.com/2',
    summary: '拆财报', published_at: '', fetched_at: null,
    source_name: '某财经播客', source_kind: '播客频道',
  },
]

describe('NewsFeedList', () => {
  it('渲染标题、来源名与类型徽标，链接外链打开', () => {
    render(<NewsFeedList items={items} />)
    const a = screen.getByRole('link', { name: /人物最新访谈/ })
    expect(a).toHaveAttribute('href', 'https://a.com/1')
    expect(a).toHaveAttribute('target', '_blank')
    expect(screen.getByText('某经济学家')).toBeInTheDocument()
    expect(screen.getByText('播客')).toBeInTheDocument()
    expect(screen.getByText('某财经播客')).toBeInTheDocument()
  })

  it('空列表显示占位提示', () => {
    render(<NewsFeedList items={[]} />)
    expect(screen.getByText(/暂无资讯/)).toBeInTheDocument()
  })
})
