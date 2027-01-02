'use client'

import { useRouter } from 'next/navigation'

/**
 * 公司详情页的「← 返回上一页」链接。
 *
 * 行为：站内有历史记录时走 router.back()，回到来源页（个股分析 / 筛选 / 持仓…）；
 * 没有站内历史（直接打开 / 新标签页）时按 href="/" 回首页。
 * 保留 `<a href="/">` 而不是 `<Link>`：中键、Cmd/Ctrl+点击等修饰键点击
 * 交给浏览器默认行为（新标签页打开首页），不被路由接管。
 */
export function BackLink({ className }: { className?: string }) {
  const router = useRouter()

  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    // 修饰键 / 中键：留给浏览器（新标签页等）
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return
    }
    if (typeof window !== 'undefined' && window.history.length > 1) {
      event.preventDefault()
      router.back()
    }
  }

  return (
    <a href="/" onClick={handleClick} className={className}>
      ← 返回上一页
    </a>
  )
}
