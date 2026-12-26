import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import InvestmentNotesPanel from '@/components/portfolio/InvestmentNotesPanel'
import * as api from '@/lib/api'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...actual,
    getInvestmentNotes: vi.fn(),
    addInvestmentNote: vi.fn(),
    updateInvestmentNote: vi.fn(),
    deleteInvestmentNote: vi.fn(),
  }
})

const notes = [
  { id: 1, code: '600519.SH', name: '贵州茅台', title: '茅台跟踪', content: '关注渠道库存与批价', created_at: '2026-12-26 10:00:00', updated_at: '2026-12-26 10:00:00' },
  { id: 2, code: 'AAPL', name: '苹果', title: '苹果笔记', content: '服务收入占比提升', created_at: '2026-12-25 09:00:00', updated_at: '2026-12-25 09:00:00' },
]

const stockOptions = [
  { code: '600519.SH', name: '贵州茅台' },
  { code: 'AAPL', name: '苹果' },
]

describe('InvestmentNotesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.getInvestmentNotes).mockResolvedValue(notes)
    vi.mocked(api.addInvestmentNote).mockResolvedValue({ success: true, id: 3 })
    vi.mocked(api.updateInvestmentNote).mockResolvedValue({ success: true, id: 1 })
    vi.mocked(api.deleteInvestmentNote).mockResolvedValue({ success: true, id: 1 })
  })

  it('渲染笔记卡片：标题、关联个股与正文', async () => {
    render(<InvestmentNotesPanel stockOptions={stockOptions} />)
    const card = await screen.findByTestId('note-card-1')
    expect(within(card).getByText('茅台跟踪')).toBeInTheDocument()
    expect(within(card).getByText('贵州茅台')).toBeInTheDocument()
    expect(within(card).getByText('关注渠道库存与批价')).toBeInTheDocument()
    expect(screen.getByTestId('note-card-2')).toBeInTheDocument()
  })

  it('关键词搜索过滤笔记', async () => {
    const user = userEvent.setup()
    render(<InvestmentNotesPanel stockOptions={stockOptions} />)
    await screen.findByTestId('note-card-1')

    await user.type(screen.getByPlaceholderText(/搜索笔记/), '批价')
    expect(screen.getByTestId('note-card-1')).toBeInTheDocument()
    expect(screen.queryByTestId('note-card-2')).not.toBeInTheDocument()
  })

  it('按关联个股筛选笔记', async () => {
    const user = userEvent.setup()
    render(<InvestmentNotesPanel stockOptions={stockOptions} />)
    await screen.findByTestId('note-card-1')

    await user.click(screen.getByRole('button', { name: '苹果' }))
    expect(screen.queryByTestId('note-card-1')).not.toBeInTheDocument()
    expect(screen.getByTestId('note-card-2')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '全部' }))
    expect(screen.getByTestId('note-card-1')).toBeInTheDocument()
  })

  it('写笔记：填写标题/正文/关联个股后提交', async () => {
    const user = userEvent.setup()
    render(<InvestmentNotesPanel stockOptions={stockOptions} />)
    await screen.findByTestId('note-card-1')

    await user.click(screen.getByRole('button', { name: /写笔记/ }))
    await user.type(screen.getByLabelText(/标题/), '苹果新品跟踪')
    await user.type(screen.getByLabelText(/正文/), '关注 iPhone 销量与毛利率')
    await user.selectOptions(screen.getByLabelText('关联个股'), 'AAPL')
    await user.click(screen.getByRole('button', { name: '保存笔记' }))

    expect(api.addInvestmentNote).toHaveBeenCalledWith({
      title: '苹果新品跟踪',
      content: '关注 iPhone 销量与毛利率',
      code: 'AAPL',
      name: '苹果',
    })
  })

  it('空标题或空正文不提交并提示', async () => {
    const user = userEvent.setup()
    render(<InvestmentNotesPanel stockOptions={stockOptions} />)
    await screen.findByTestId('note-card-1')

    await user.click(screen.getByRole('button', { name: /写笔记/ }))
    await user.click(screen.getByRole('button', { name: '保存笔记' }))
    expect(screen.getByText('请填写笔记标题')).toBeInTheDocument()
    expect(api.addInvestmentNote).not.toHaveBeenCalled()
  })

  it('编辑已有笔记：表单回填并提交更新', async () => {
    const user = userEvent.setup()
    render(<InvestmentNotesPanel stockOptions={stockOptions} />)
    const card = await screen.findByTestId('note-card-1')
    await user.click(within(card).getByRole('button', { name: '编辑' }))

    const titleInput = screen.getByLabelText(/标题/)
    expect(titleInput).toHaveValue('茅台跟踪')
    await user.clear(titleInput)
    await user.type(titleInput, '茅台跟踪（修订）')
    await user.click(screen.getByRole('button', { name: '保存笔记' }))

    expect(api.updateInvestmentNote).toHaveBeenCalledWith(1, expect.objectContaining({
      title: '茅台跟踪（修订）',
      content: '关注渠道库存与批价',
      code: '600519.SH',
    }))
  })

  it('删除笔记：确认后调用接口', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<InvestmentNotesPanel stockOptions={stockOptions} />)
    const card = await screen.findByTestId('note-card-1')
    await user.click(within(card).getByRole('button', { name: '删除' }))

    expect(confirmSpy).toHaveBeenCalled()
    expect(api.deleteInvestmentNote).toHaveBeenCalledWith(1)
    confirmSpy.mockRestore()
  })

  it('无笔记时显示空态', async () => {
    vi.mocked(api.getInvestmentNotes).mockResolvedValue([])
    render(<InvestmentNotesPanel stockOptions={stockOptions} />)
    expect(await screen.findByText(/还没有笔记/)).toBeInTheDocument()
  })
})
