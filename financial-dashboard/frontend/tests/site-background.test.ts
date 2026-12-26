import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, statSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'

/**
 * 全站自然风景背景契约：本地高清图片 + 蓝色遮罩 + 深浅两套 token。
 * 保证图片随项目一起部署、不依赖外部图床，且文字可读性有遮罩兜底。
 */
const css = readFileSync(resolve(process.cwd(), 'app/globals.css'), 'utf8')
const img = resolve(process.cwd(), 'public/backgrounds/landscape.jpg')

describe('全站自然风景背景', () => {
  it('本地存在高清 JPEG 背景图', () => {
    expect(existsSync(img)).toBe(true)
    const buf = readFileSync(img)
    expect(buf[0]).toBe(0xff)
    expect(buf[1]).toBe(0xd8)
    expect(statSync(img).size).toBeGreaterThan(100_000)
  })

  it('CSS 将风景图设为 body 固定背景并叠加蓝色遮罩', () => {
    expect(css).toContain("url('/backgrounds/landscape.jpg')")
    expect(css).toContain('background-attachment: fixed')
    expect(css).toContain('background-size: cover')
    expect(css).toContain('--site-overlay')
    expect(css).toContain('.site-page')
  })

  it('浅色与深色模式都定义了背景遮罩 token', () => {
    const darkBlock = css.match(/\.dark\s*\{[\s\S]*?\}/)?.[0] ?? ''
    expect(darkBlock).toContain('--site-overlay')
    expect(css.match(/--site-overlay\s*:/g)?.length).toBeGreaterThanOrEqual(2)
  })

  it('各页面根容器透明化，风景背景不被不透明底色盖住', () => {
    const appDir = resolve(process.cwd(), 'app')
    const pageFiles: string[] = []
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (entry.name === 'page.tsx') pageFiles.push(full)
      }
    }
    walk(appDir)
    expect(pageFiles.length).toBeGreaterThanOrEqual(5)
    for (const file of pageFiles) {
      const main = readFileSync(file, 'utf8').match(/<main[^>]*>/)?.[0] ?? ''
      expect(main, file).toMatch(/site-page|capital-page/)
      expect(main, file).not.toMatch(/\bbg-gray-50\b/)
    }
    // 公司页状态占位（加载/错误/空数据）同样不能有不透明整屏底
    const stateFile = resolve(process.cwd(), 'components/company/CompanyPageState.tsx')
    expect(readFileSync(stateFile, 'utf8')).not.toMatch(/min-h-screen bg-gray-50/)
  })
})
