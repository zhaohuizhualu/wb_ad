import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import NotesCell from '@/components/portfolio/NotesCell'

/**
 * NotesCell：表格里的备注列。
 *
 * 这个组件看起来简单，但它决定了「没有备注」和「备注是空字符串」
 * 是否显示成一样的东西——持仓表里两种数据都可能出现，
 * 如果空字符串显示成空白而不是「-」，整列会出现视觉上的空洞。
 */
describe('NotesCell', () => {
  it('null 备注显示短横线', () => {
    render(<NotesCell notes={null} />)
    expect(screen.getByText('-')).toBeInTheDocument()
  })

  it('undefined 备注显示短横线', () => {
    render(<NotesCell notes={undefined} />)
    expect(screen.getByText('-')).toBeInTheDocument()
  })

  it('空字符串同样显示短横线（不渲染空 div）', () => {
    const { container } = render(<NotesCell notes="" />)
    expect(screen.getByText('-')).toBeInTheDocument()
    // 没有备注时不应生成可点击的截断容器
    expect(container.querySelector('.truncate')).toBeNull()
  })

  it('有备注时默认只显示一处（未展开）', () => {
    render(<NotesCell notes="等待财报确认" />)
    expect(screen.getAllByText('等待财报确认')).toHaveLength(1)
  })

  it('点击后展开浮层，同一文本出现两处', async () => {
    const user = userEvent.setup()
    render(<NotesCell notes="等待财报确认" />)

    await user.click(screen.getByText('等待财报确认'))

    // 截断容器 + 浮层各一份
    expect(screen.getAllByText('等待财报确认')).toHaveLength(2)
  })

  it('再次点击浮层内容可收起', async () => {
    const user = userEvent.setup()
    render(<NotesCell notes="等待财报确认" />)

    await user.click(screen.getByText('等待财报确认'))
    expect(screen.getAllByText('等待财报确认')).toHaveLength(2)

    // 浮层本体是第二处，点它收起
    await user.click(screen.getAllByText('等待财报确认')[1])
    expect(screen.getAllByText('等待财报确认')).toHaveLength(1)
  })

  it('再次点击截断容器本身可收起（toggle 语义）', async () => {
    const user = userEvent.setup()
    render(<NotesCell notes="备注内容" />)

    const truncate = screen.getByTitle('点击查看全部')
    await user.click(truncate)
    expect(screen.getAllByText('备注内容')).toHaveLength(2)

    // 关键：点的是第一处（截断容器），不是浮层本体。
    // 浮层本体有独立的关闭处理，点它会绕开 toggle 分支，
    // 从而测不出「展开后无法收起」这种回归。
    await user.click(truncate)
    expect(screen.getAllByText('备注内容')).toHaveLength(1)
  })

  it('点击遮罩层可收起', async () => {
    const user = userEvent.setup()
    const { container } = render(<NotesCell notes="备注内容" />)

    await user.click(screen.getByText('备注内容'))
    const overlay = container.querySelector('.fixed.inset-0')
    expect(overlay).not.toBeNull()

    await user.click(overlay as Element)
    expect(screen.getAllByText('备注内容')).toHaveLength(1)
  })

  it('长备注在截断容器上带 maxWidth 限制', () => {
    render(<NotesCell notes={'很长的备注'.repeat(20)} />)
    const truncate = screen.getByTitle('点击查看全部')
    expect(truncate).toHaveStyle({ maxWidth: '120px' })
  })
})
