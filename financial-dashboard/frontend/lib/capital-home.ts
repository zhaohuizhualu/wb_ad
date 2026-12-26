/**
 * 有为无畏资本 · 官网首页内容契约。
 *
 * 品牌名、顶部六大板块入口与主体三块（公司介绍 / 投资哲学 / 价值观）
 * 集中于此，作为全局导航、首页渲染与测试的共同真相源。
 * 新增板块只需在此登记，导航与首页入口同步生效。
 */

export const BRAND_NAME = '有为无畏资本'
export const BRAND_TAGLINE = '以财务事实为锚，做长期、独立、有纪律的资本管理'

export interface HomeSection {
  key: string
  label: string
  href: string
  desc: string
}

/** 全局导航共享的六个板块入口，顺序固定。 */
export const HOME_SECTIONS: HomeSection[] = [
  { key: 'companies', label: '个股分析', href: '/companies', desc: '逐家公司财务数据、指标与估值' },
  { key: 'macro', label: '宏观分析', href: '/macro', desc: '美国、中国与全球巴菲特指数历史' },
  { key: 'news', label: '金融资讯', href: '/news', desc: '监控人物、播客与财经来源动态' },
  { key: 'screener', label: '股票筛选', href: '/screener', desc: '按财务与股息条件筛选标的' },
  { key: 'portfolio', label: '我的资产', href: '/portfolio', desc: '持仓、清仓、股息与市场分布' },
  { key: 'blog', label: '我的博客', href: '/blog', desc: '研究笔记、复盘与长期思考' },
]

export interface FirmIntro {
  heading: string
  paragraphs: string[]
}

export const FIRM_INTRO: FirmIntro = {
  heading: '关于有为无畏资本',
  paragraphs: [
    '有为无畏资本是一家以基本面研究为立身之本的资本管理机构，专注跨市场权益资产的长期配置。我们相信，投资收益最终来自企业真实创造的自由现金流与持续分红，而非市场的短期情绪。',
    '「有为」是有所作为：把研究做深、把口径做实，用可核查的财务数据替代故事，把认知转化为有纪律的行动；「无畏」是不随波逐流：不追热点、不惧波动，在价格与价值背离时保持独立判断与耐心。',
    '本站公开公司财务数据、研究框架与资讯监控，作为投资研究与记录的工作台；所有内容仅用于研究与交流，不构成任何投资建议。',
  ],
}

export interface PhilosophyItem {
  title: string
  desc: string
}

export const INVESTMENT_PHILOSOPHY: PhilosophyItem[] = [
  {
    title: '以财务事实为锚',
    desc: '从营收、利润、自由现金流与分红出发，用统一、可溯源、可解释的口径评估企业；先看清生意，再谈论价格。',
  },
  {
    title: '安全边际与能力圈',
    desc: '只在真正看得懂的生意里下注，买入价格必须为不确定性留出足够余量；不懂不做，宁可错过也不勉强。',
  },
  {
    title: '长期复利与逆向',
    desc: '把时间当作朋友，让优质资产与分红持续复利；在市场情绪极端时保持冷静，敢于独立承担正确的孤独。',
  },
]

export interface ValueItem {
  title: string
  desc: string
}

export const CORE_VALUES: ValueItem[] = [
  { title: '独立', desc: '不盲从共识与权威，每一个结论都经过自己的验证。' },
  { title: '克制', desc: '不频繁交易、不追逐短期排名，以纪律约束冲动。' },
  { title: '透明', desc: '统计口径清晰写明、数据来源可追溯、假设前提公开。' },
  { title: '长期', desc: '以跨越周期的结果衡量成败，而非一时的涨跌。' },
]

export const DISCLAIMER =
  '风险提示：本站内容仅为研究与记录，不构成投资建议；市场有风险，决策需独立判断。'

/** 按路径查找首页板块入口；未知路径返回 undefined。 */
export const findHomeSection = (href: string): HomeSection | undefined =>
  HOME_SECTIONS.find((s) => s.href === href)
