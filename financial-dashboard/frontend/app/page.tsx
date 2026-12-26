import {
  BRAND_NAME,
  BRAND_TAGLINE,
  FIRM_INTRO,
  INVESTMENT_PHILOSOPHY,
  CORE_VALUES,
  DISCLAIMER,
} from '@/lib/capital-home'

const PHILOSOPHY_TONES = ['capital-philosophy-1', 'capital-philosophy-2', 'capital-philosophy-3']

export default function Home() {
  return (
    <main className="capital-page min-h-screen">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
        {/* 品牌主视觉：蓝色渐变 + 柔和光晕 */}
        <section className="capital-hero relative mb-8 overflow-hidden rounded-3xl px-6 py-12 shadow-lg sm:px-10 sm:py-16">
          <div className="capital-glow pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full blur-3xl" aria-hidden="true" />
          <div className="capital-glow pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full blur-3xl" aria-hidden="true" />
          <div className="relative">
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-[0.25em] text-white">
              CAPITAL MANAGEMENT
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-5xl">
              {BRAND_NAME}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/90 sm:text-lg">
              {BRAND_TAGLINE}
            </p>
            <div className="mt-8 h-1 w-16 rounded-full bg-white/70" aria-hidden="true" />
          </div>
        </section>

        {/* 公司介绍 */}
        <section data-testid="firm-intro" className="capital-card mb-6 rounded-2xl border p-6 shadow-sm sm:p-8">
          <div className="mb-4 flex items-center gap-3">
            <span className="capital-accent-soft capital-accent rounded-lg px-2.5 py-1 text-xs font-bold">01</span>
            <h2 className="capital-heading text-xl font-bold">{FIRM_INTRO.heading}</h2>
          </div>
          <div className="capital-body space-y-3 text-sm leading-7 sm:text-base">
            {FIRM_INTRO.paragraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
        </section>

        {/* 投资哲学 */}
        <section data-testid="investment-philosophy" className="capital-card mb-6 rounded-2xl border p-6 shadow-sm sm:p-8">
          <div className="mb-5 flex items-center gap-3">
            <span className="capital-accent-soft capital-accent rounded-lg px-2.5 py-1 text-xs font-bold">02</span>
            <div>
              <h2 className="capital-heading text-xl font-bold">投资哲学</h2>
              <p className="capital-muted mt-1 text-xs">我们如何判断一家企业、一笔投资</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {INVESTMENT_PHILOSOPHY.map((item, index) => (
              <div key={item.title} className={`${PHILOSOPHY_TONES[index]} rounded-xl border border-transparent p-5`}>
                <div className="capital-accent-soft capital-accent inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold">
                  0{index + 1}
                </div>
                <h3 className="capital-heading mt-3 text-base font-bold">{item.title}</h3>
                <p className="capital-body mt-2 text-sm leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 价值观 */}
        <section data-testid="core-values" className="capital-card mb-8 rounded-2xl border p-6 shadow-sm sm:p-8">
          <div className="mb-5 flex items-center gap-3">
            <span className="capital-accent-soft capital-accent rounded-lg px-2.5 py-1 text-xs font-bold">03</span>
            <div>
              <h2 className="capital-heading text-xl font-bold">价值观</h2>
              <p className="capital-muted mt-1 text-xs">约束长期行为的四条原则</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CORE_VALUES.map((item) => (
              <div key={item.title} className="capital-value rounded-xl border border-transparent p-5">
                <div className="capital-accent text-lg font-bold">{item.title}</div>
                <p className="capital-body mt-2 text-sm leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <footer className="capital-footer capital-muted border-t pt-5 text-xs leading-relaxed">
          {DISCLAIMER}
        </footer>
      </div>
    </main>
  )
}
