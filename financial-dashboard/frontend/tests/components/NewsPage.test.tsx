import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import NewsPage from '@/app/news/page'
import * as api from '@/lib/api'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...actual,
    getNewsSources: vi.fn(),
    getNewsItems: vi.fn(),
    addNewsSource: vi.fn(),
    updateNewsSource: vi.fn(),
    deleteNewsSource: vi.fn(),
    refreshNews: vi.fn(),
  }
})

const sources = [
  { id: 1, name: '某经济学家', kind: '人物', rss_url: null, enabled: true, last_fetched_at: null, created_at: null },
  { id: 2, name: '某财经播客', kind: '播客频道', rss_url: 'https://pod.example/rss', enabled: false, last_fetched_at: null, created_at: null },
]

const items = [
  { id: 10, source_id: 1, title: '人物访谈', url: 'https://a.com/1', summary: null, published_at: '2026-12-26 09:00:00', fetched_at: null },
  { id: 11, source_id: 2, title: '播客新集', url: 'https://b.com/1', summary: null, published_at: '2026-12-26 10:00:00', fetched_at: null },
]

describe('NewsPage 来源配置', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.getNewsSources).mockResolvedValue(sources)
    vi.mocked(api.getNewsItems).mockResolvedValue(items)
    vi.mocked(api.addNewsSource).mockResolvedValue({ id: 3, name: '新来源', kind: '人物', rss_url: null, enabled: true, last_fetched_at: null, created_at: null })
    vi.mocked(api.updateNewsSource).mockResolvedValue(sources[0])
    vi.mocked(api.deleteNewsSource).mockResolvedValue({ success: true })
    vi.mocked(api.refreshNews).mockResolvedValue({ inserted: 2, sources: 1 })
  })

  it('添加来源只需名称/关键词 + 类型，RSS 可留空', async () => {
    const user = userEvent.setup()
    render(<NewsPage />)
    await screen.findAllByTestId('news-source-row')

    await user.type(screen.getByPlaceholderText(/某财经人物/), '新来源')
    await user.click(screen.getByRole('button', { name: '添加监控' }))

    expect(api.addNewsSource).toHaveBeenCalledWith(
      expect.objectContaining({ name: '新来源', kind: '人物', rss_url: null })
    )
  })

  it('空名称不会提交', async () => {
    const user = userEvent.setup()
    render(<NewsPage />)
    await screen.findAllByTestId('news-source-row')
    await user.click(screen.getByRole('button', { name: '添加监控' }))
    expect(api.addNewsSource).not.toHaveBeenCalled()
    expect(screen.getByText(/请填写名称或关键词/)).toBeInTheDocument()
  })

  it('启停开关与删除生效', async () => {
    const user = userEvent.setup()
    render(<NewsPage />)
    await screen.findAllByTestId('news-source-row')

    const rows = screen.getAllByTestId('news-source-row')
    const first = within(rows[0])
    await user.click(first.getByRole('button', { name: /停用/ }))
    expect(api.updateNewsSource).toHaveBeenCalledWith(1, { enabled: false })

    await user.click(first.getByRole('button', { name: '删除' }))
    expect(api.deleteNewsSource).toHaveBeenCalledWith(1)
  })

  it('手动刷新触发抓取', async () => {
    const user = userEvent.setup()
    render(<NewsPage />)
    await screen.findAllByTestId('news-source-row')
    await user.click(screen.getByRole('button', { name: '立即刷新' }))
    expect(api.refreshNews).toHaveBeenCalled()
  })

  it('按类型筛选资讯流', async () => {
    const user = userEvent.setup()
    render(<NewsPage />)
    await screen.findByText('人物访谈')

    expect(screen.getByText('播客新集')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '播客' }))
    expect(screen.queryByText('人物访谈')).not.toBeInTheDocument()
    expect(screen.getByText('播客新集')).toBeInTheDocument()
  })
})
