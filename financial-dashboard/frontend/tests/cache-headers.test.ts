import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * HTML 缓存策略契约：页面响应必须 no-store。
 *
 * 背景：Next 对静态预渲染页面默认下发 s-maxage=31536000，重新部署后
 * 浏览器可能沿用旧 HTML + 旧 chunk，调用已不存在的 API 路径，导致
 * 资讯页「添加监控来源」等交互失效。此测试锁定修复，防止配置回退。
 */
const cfg = readFileSync(resolve(process.cwd(), 'next.config.js'), 'utf8')

describe('HTML 缓存策略', () => {
  it('页面路径下发 Cache-Control: no-store', () => {
    expect(cfg).toContain('async headers()')
    expect(cfg).toContain("headers: [{ key: 'Cache-Control', value: 'no-store' }]")
  })

  it('no-store 规则排除带哈希的静态资源与 public 图片', () => {
    expect(cfg).toContain('/((?!_next/static|_next/image|favicon.ico|logos|backgrounds).*)')
  })

  it('构建产物保持 immutable 长缓存', () => {
    expect(cfg).toContain("source: '/_next/static/:path*'")
    expect(cfg).toContain("value: 'public, max-age=31536000, immutable'")
  })
})