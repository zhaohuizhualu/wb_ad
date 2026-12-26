import './globals.css'
import type { Metadata } from 'next'
import ThemeToggle from '@/components/ThemeToggle'
import TopNav from '@/components/TopNav'
import { BRAND_NAME, BRAND_TAGLINE } from '@/lib/capital-home'

export const metadata: Metadata = {
  title: BRAND_NAME,
  description: `${BRAND_NAME} · ${BRAND_TAGLINE}`,
}

// 首屏防闪烁：在页面渲染前根据 localStorage / 系统偏好应用 dark class
const themeInitScript = `
(function(){
  try{
    var t = localStorage.getItem('theme');
    var d = t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (d) document.documentElement.classList.add('dark');
  }catch(e){}
})();
`

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <TopNav />
        {children}
        <ThemeToggle />
      </body>
    </html>
  )
}
