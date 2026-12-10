import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * 深色模式 token 化的结构契约。
 *
 * 设计意图：所有深色色值必须集中在 :root / .dark 两个定义块中，
 * 其余覆盖规则只允许通过 var(--token) 引用。这样主题只有一个真相源，
 * 新增/修改颜色不必在几十条 .dark .xxx 规则里翻找魔法数字。
 *
 * 这三条断言都不是外观断言（不判断颜色好不好看），而是结构断言：
 * 保证「色值集中 + 引用闭合 + 不回退」，视觉保持不变。
 */
const css = readFileSync(
  resolve(process.cwd(), 'app/globals.css'),
  'utf8',
)

// 去掉两个定义块，剩下的就是「使用区」（.dark .xxx 等覆盖规则）
const usageCss = css
  .replace(/:root\s*\{[\s\S]*?\}/g, '')
  .replace(/^\.dark\s*\{[\s\S]*?\}/gm, '')

describe('深色模式 token 化', () => {
  it('使用区不得出现裸 hex，必须全部走 var(--token)', () => {
    const bareHex = usageCss.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []
    expect(bareHex, `仍有 ${bareHex.length} 处裸 hex 未 token 化: ${bareHex.join(', ')}`).toEqual([])
  })

  it('所有 var(--token) 引用都必须在定义块中有对应定义', () => {
    const defined = new Set(
      Array.from(css.matchAll(/(--[a-z0-9-]+)\s*:/g)).map((m) => m[1]),
    )
    const used = Array.from(css.matchAll(/var\((--[a-z0-9-]+)/g)).map((m) => m[1])
    const missing = used.filter((token) => !defined.has(token))
    expect(missing, `未定义的 token: ${missing.join(', ')}`).toEqual([])
  })

  it('token 定义数量不低于棘轮基线，防止退回散落 hex', () => {
    const defined = new Set(
      Array.from(css.matchAll(/(--[a-z0-9-]+)\s*:/g)).map((m) => m[1]),
    )
    // 基线：gray 10 阶 + 深色语义 token。设保守下限防止逐步回退。
    expect(defined.size).toBeGreaterThanOrEqual(30)
  })
})
