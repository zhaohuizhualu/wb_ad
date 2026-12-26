import './globals.css'
import type { Metadata } from 'next'
import ThemeToggle from '@/components/ThemeToggle'

export const metadata: Metadata = {
  title: '金融财务工作站',
  description: '公司财务数据、金融资讯与个人研究笔记',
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
        <nav className="border-b border-gray-200 bg-white">
          <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:gap-6 sm:px-6">
            <a href="/" className="shrink-0 text-base font-bold text-gray-900 hover:text-blue-700 sm:text-lg">
              金融财务工作站
            </a>
            <div className="flex min-w-0 gap-4 overflow-x-auto whitespace-nowrap text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-6">
              <a href="/" className="shrink-0 text-gray-600 hover:text-blue-600 hover:underline">
                工作台
              </a>
              <a href="/portfolio" className="shrink-0 text-gray-600 hover:text-blue-600 hover:underline">
                我的资产
              </a>
              <a href="/news" className="shrink-0 text-gray-600 hover:text-blue-600 hover:underline">
                金融资讯
              </a>
              <a href="/screener" className="shrink-0 text-gray-600 hover:text-blue-600 hover:underline">
                筛选股票
              </a>
              <a href="/blog" className="shrink-0 text-gray-600 hover:text-blue-600 hover:underline">
                我的博客
              </a>
            </div>
          </div>
        </nav>
        {children}
        <ThemeToggle />
      </body>
    </html>
  )
}
