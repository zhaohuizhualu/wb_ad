import { BRAND_NAME, HOME_SECTIONS } from '@/lib/capital-home'

/** 全站顶部导航：品牌独占最左侧，六大板块入口整体靠右，手机端导航可横向滚动。 */
export default function TopNav() {
  return (
    <nav className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:gap-6 sm:px-6">
        <a href="/" className="shrink-0 text-base font-bold text-blue-700 hover:text-blue-600 sm:text-lg">
          {BRAND_NAME}
        </a>
        <div className="flex min-w-0 gap-4 overflow-x-auto whitespace-nowrap text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-6">
          {HOME_SECTIONS.map((section) => (
            <a
              key={section.key}
              href={section.href}
              className="shrink-0 text-gray-600 hover:text-blue-600 hover:underline"
            >
              {section.label}
            </a>
          ))}
        </div>
      </div>
    </nav>
  )
}
