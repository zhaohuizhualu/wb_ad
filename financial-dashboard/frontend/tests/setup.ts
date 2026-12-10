/**
 * 全局测试初始化。
 *
 * 1. 注册 @testing-library/jest-dom 的 DOM 断言（toBeInTheDocument 等）。
 * 2. 手动 cleanup：@testing-library/react 的「自动清理」依赖全局 afterEach
 *    存在，而 vitest 默认不注入全局 API（globals: false）。
 *    不显式清理的话，前一个用例渲染的 DOM 会留在 document.body 里，
 *    后续 getByText / getByTitle 会撞到「找到多个元素」而失败——
 *    这个坑在第一次跑组件测试时就踩到了。
 */
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

afterEach(() => {
  cleanup()
})
