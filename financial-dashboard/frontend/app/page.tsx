import Link from 'next/link'
import {
  BRAND_NAME,
  BRAND_TAGLINE,
  HOME_SECTIONS,
  FIRM_INTRO,
  INVESTMENT_PHILOSOPHY,
  CORE_VALUES,
  DISCLAIMER,
} from '@/lib/capital-home'

export default function Home() {
  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
        {/* 第一行：五大板块入口，手机可两列平铺 */}
        <section data-testid="home-sections" aria-label="板块入口" className="mb-10">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {HOME_SECTIONS.map((section) => (
              <Link
                key={section.key}
                href={section.href}
                className="group flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-500 last:col-span-2 sm:last:col-span-1"
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-gray-900 group-hover:text-blue-700">
                    {section.label}
                  </span>
                  <span className="text-gray-400 transition group-hover:translate-x-0.5 group-hover:text-blue-600" aria-hidden="true">
                    →
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-gray-500">{section.desc}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* 品牌主视觉 */}
        <section className="mb-10 rounded-3xl border border-gray-200 bg-white px-6 py-10 shadow-sm sm:px-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-blue-600">CAPITAL MANAGEMENT</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
            {BRAND_NAME}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-gray-600 sm:text-lg">
            {BRAND_TAGLINE}
          </p>
        </section>

        {/* 公司介绍 */}
        <section data-testid="firm-intro" className="mb-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-bold text-gray-900">{FIRM_INTRO.heading}</h2>
          <div className="mt-4 space-y-3 text-sm leading-7 text-gray-600 sm:text-base">
            {FIRM_INTRO.paragraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
        </section>

        {/* 投资哲学 */}
        <section data-testid="investment-philosophy" className="mb-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-gray-900">投资哲学</h2>
            <p className="mt-1 text-xs text-gray-400">我们如何判断一家企业、一笔投资</p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {INVESTMENT_PHILOSOPHY.map((item, index) => (
              <div key={item.title} className="rounded-xl border border-gray-100 bg-gray-50 p-5">
                <div className="text-xs font-semibold text-blue-600">0{index + 1}</div>
                <h3 className="mt-2 text-base font-bold text-gray-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 价值观 */}
        <section data-testid="core-values" className="mb-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-gray-900">价值观</h2>
            <p className="mt-1 text-xs text-gray-400">约束长期行为的四条原则</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CORE_VALUES.map((item) => (
              <div key={item.title} className="rounded-xl border border-gray-100 p-5">
                <h3 className="text-base font-bold text-gray-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <footer className="border-t border-gray-200 pt-5 text-xs leading-relaxed text-gray-400">
          {DISCLAIMER}
        </footer>
      </div>
    </main>
  )
}
