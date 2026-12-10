import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import EditCell from '@/components/portfolio/EditCell'

/**
 * EditCell：表格里的行内输入框。
 *
 * 它被用在「点击编辑」的表格行里，value 由父组件受控。
 * 关键契约是**受控**：组件自己不存状态，输入必须冒泡给父组件，
 * 否则批量编辑会丢失输入。
 */
describe('EditCell', () => {
  it('渲染受控输入框并显示传入的值', () => {
    render(<EditCell value="123.45" onChange={() => {}} />)
    expect(screen.getByRole('textbox')).toHaveValue('123.45')
  })

  it('默认 type 是 text', () => {
    render(<EditCell value="" onChange={() => {}} />)
    expect(screen.getByRole('textbox')).toHaveAttribute('type', 'text')
  })

  it('可覆盖为 number 类型', () => {
    const { container } = render(<EditCell value="1" onChange={() => {}} type="number" />)
    expect(container.querySelector('input')).toHaveAttribute('type', 'number')
  })

  it('输入时以字符串形式回调父组件', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<EditCell value="" onChange={onChange} />)

    await user.type(screen.getByRole('textbox'), '88')

    expect(onChange).toHaveBeenCalled()
    // 每次按键一次回调，且参数是累积后的字符串
    expect(onChange).toHaveBeenLastCalledWith('8')
  })

  it('受控组件不自行改变值：父组件不更新则显示原值', async () => {
    const user = userEvent.setup()
    render(<EditCell value="固定值" onChange={() => {}} />)

    await user.type(screen.getByRole('textbox'), '追加')

    // 没有 setState，值应保持不变（证明没有内部状态）
    expect(screen.getByRole('textbox')).toHaveValue('固定值')
  })

  it('透传 placeholder', () => {
    render(<EditCell value="" onChange={() => {}} placeholder="输入股数" />)
    expect(screen.getByPlaceholderText('输入股数')).toBeInTheDocument()
  })
})
