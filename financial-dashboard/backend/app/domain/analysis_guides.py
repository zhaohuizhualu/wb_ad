"""全站财务分析的「新手分类导览」（领域层，纯数据）。

普通用户往往不知道该看哪个指标，这里为每个大类提供：
- ``title`` / ``question``：通俗标题与这一类回答的核心问题；
- ``intro``：一段白话介绍，说明这一类指标用来看什么；
- ``tip``：阅读建议，提醒常见误用；
- ``groups``：把大类内指标再按语义分成 2~3 个小组，每组带一句说明。

``PLAIN_HINTS`` 为每项候选指标提供一句大白话解读，与 ``description``
的专业定义并列展示，降低理解门槛。
"""
from app.domain.analysis_metrics import metric_definitions

# 与 analysis_catalog.CATEGORY_ORDER 保持同序，由测试锁定一致性。
_GUIDES = [
    {
        "category": "规模",
        "title": "生意有多大",
        "question": "这家公司一年做多少生意、家底有多厚？",
        "intro": "先看收入和利润的绝对体量，再看资产、负债与股本，快速判断公司在行业里的分量。",
        "tip": "绝对金额适合同市场、同币种横向比较；跨市场请注意币种差异。",
        "groups": [
            ("经营体量", "一年进账多少、花掉多少、最后留下多少",
             ["revenue", "operating_cost", "gross_profit", "net_profit"]),
            ("家底与股本", "资产负债表上的规模，以及计算每股指标的分母",
             ["total_assets", "total_liabilities", "total_equity", "total_shares"]),
        ],
    },
    {
        "category": "盈利",
        "title": "赚钱能力强不强",
        "question": "每做 100 元生意能留下多少？投入的钱回报高不高？",
        "intro": "利润率看生意本身赚不赚，ROE、ROA、ROIC 看股东与资本投入的回报效率。",
        "tip": "先看毛利率判断生意模式，再看 ROE，并留意回报是不是靠高杠杆堆出来的。",
        "groups": [
            ("利润率", "每一元收入里能留下多少毛利、营业利润与净利",
             ["gross_margin", "net_margin", "operating_margin"]),
            ("资本回报", "股东、总资产与全部投入资本的回报效率",
             ["roe", "roa", "roic"]),
            ("利润口径", "不同层次的利润金额，区分主业与一次性收益",
             ["operating_profit", "deducted_net_profit", "ebitda"]),
        ],
    },
    {
        "category": "成长",
        "title": "还在长大吗",
        "question": "收入和利润是在扩张还是收缩？增长稳不稳？",
        "intro": "同比增速看最近一年的变化，复合增速看多年平均步伐，可以平滑掉单年波动。",
        "tip": "把营收增速和净利增速放在一起看：利润增速持续快于营收，往往意味着效率改善。",
        "groups": [
            ("年度增速", "与上年相比的扩张速度，覆盖收入、利润与每股收益",
             ["revenue_yoy", "gross_profit_yoy", "net_profit_yoy", "deducted_net_profit_yoy", "eps_yoy"]),
            ("资产扩张", "资产与净资产的增长，看公司是否在加码投入",
             ["total_assets_yoy", "equity_yoy"]),
            ("长期复利", "跨越数年的平均年化增速，减少单年偶然性",
             ["revenue_cagr_3y", "net_profit_cagr_5y"]),
        ],
    },
    {
        "category": "偿债",
        "title": "借钱稳不稳",
        "question": "负债重不重？短期债务还不上怎么办？",
        "intro": "资产负债率看整体杠杆，流动、速动与现金比率看短期安全垫，利息保障倍数看利润够不够付利息。",
        "tip": "重资产与金融行业天然杠杆高，宜与同行比较，不要只凭单一数字下结论。",
        "groups": [
            ("整体杠杆", "借了多少钱、杠杆放大了多少倍",
             ["debt_asset_ratio", "equity_multiplier", "interest_bearing_debt_ratio", "net_debt_to_ebitda"]),
            ("短期安全垫", "一年内到期的债，手头资产够不够覆盖",
             ["current_ratio", "quick_ratio", "cash_ratio"]),
            ("付息能力", "经营利润对利息费用的覆盖程度",
             ["interest_coverage"]),
        ],
    },
    {
        "category": "营运",
        "title": "经营转得快不快",
        "question": "货多久卖得掉、钱多久收得回、资产用得勤不勤？",
        "intro": "周转天数越短，一般说明运营效率越高；营业周期等于存货天数加上应收账款天数。",
        "tip": "不同业态差异很大（零售与重工不可直接比），请与同行业公司对照。",
        "groups": [
            ("回款与存货", "从采购、备货到收回货款各要多少天",
             ["receivables_days", "inventory_days", "payable_days", "operating_cycle"]),
            ("资产效率", "总资产与固定资产周转的速度与倍数",
             ["total_assets_days", "fixed_asset_turnover"]),
        ],
    },
    {
        "category": "现金流",
        "title": "利润是不是真金白银",
        "question": "账面赚的钱拿到了吗？能自由支配的现金有多少？",
        "intro": "经营现金流反映主业造血能力，自由现金流是扣掉必要投入后的余钱，净现比检验利润含金量。",
        "tip": "若净利润长期明显高于经营现金流，需留意应收账款或存货是否积压。",
        "groups": [
            ("造血与自由现金", "主业创造的现金，以及可自由分配的余钱",
             ["operating_cash_flow", "free_cash_flow", "fcff"]),
            ("现金质量", "现金与收入、利润的匹配度及变化趋势",
             ["ocf_to_revenue", "ocf_to_net_profit", "fcf_yield", "ocf_yoy"]),
            ("资金去向", "投资与筹资活动带来的现金进出",
             ["investing_cash_flow", "financing_cash_flow"]),
        ],
    },
    {
        "category": "每股",
        "title": "摊到一股是多少",
        "question": "不考虑公司大小，单股能分到多少利润、资产和现金？",
        "intro": "每股收益便于跨公司比价和计算市盈率，每股净资产是账面价值，每股派息是到手分红。",
        "tip": "留意增发、送转与拆股对历年每股数据的稀释或摊薄影响。",
        "groups": [
            ("每股盈利与资产", "单股对应的利润、账面资产与留存收益",
             ["eps_basic", "eps_diluted", "bps", "undistributed_profit_per_share"]),
            ("每股现金与派息", "单股对应的经营现金流与现金分红",
             ["ocf_per_share", "dividend_per_share"]),
        ],
    },
    {
        "category": "分红",
        "title": "给股东分多少钱",
        "question": "公司愿不愿意、能不能持续拿现金回报股东？",
        "intro": "股息率看相对股价的现金回报，分红总额看绝对派现规模，分红率看利润里拿出多少来分。",
        "tip": "高股息要看可持续性，结合自由现金流和负债一起看，别只盯某一年。",
        "groups": [
            ("历年派现", "按报告年度计算的股息率与派现总额（当前 A 股）",
             ["dividend_yield", "dividend_amount"]),
            ("分红力度", "利润中用于分红的比例与滚动股息率",
             ["payout_ratio", "dividend_yield_ttm"]),
        ],
    },
    {
        "category": "估值",
        "title": "现在贵不贵",
        "question": "按当前价格买入，相对盈利、资产和现金流是便宜还是贵？",
        "intro": "PE 看盈利倍数、PB 看资产倍数、PS 与 PCF 看营收和现金流倍数，EV/EBITDA 适合跨资本结构比较。",
        "tip": "估值要和公司自身历史及同行比；低 PE 不一定便宜，可能隐含增长放缓预期。",
        "groups": [
            ("常用倍数", "市值相对盈利、账面资产、收入与现金流的倍数",
             ["pe_ttm", "pb", "ps", "pcf"]),
            ("整体价值", "整个公司的市场价值与收购代价",
             ["market_cap", "ev", "ev_ebitda"]),
            ("历史位置", "当前估值处在自身历史区间的什么水平",
             ["valuation_percentile"]),
        ],
    },
    {
        "category": "复合",
        "title": "综合体检",
        "question": "回报质量到底来自哪里？长期稳不稳？",
        "intro": "杜邦拆解把 ROE 拆成净利率、周转率与权益乘数；ROE 稳定性用波动衡量长期一致性。",
        "tip": "适合深度研究时把盈利、营运与杠杆三个维度串起来判断。",
        "groups": [
            ("回报拆解", "把 ROE 拆开，看清利润率、周转与杠杆各自的贡献",
             ["dupont_roe"]),
            ("长期稳定", "衡量多年盈利的一致性，波动越小越稳",
             ["roe_stability"]),
        ],
    },
]

# 每项候选指标的一句大白话解读，与专业描述互补。
PLAIN_HINTS = {
    "revenue": "一年总共做成多少生意，看公司体量的第一眼",
    "gross_profit": "收入扣掉直接成本后剩下的钱，还没扣费用",
    "net_profit": "扣完成本、费用与税后，最终归股东的钱",
    "operating_cost": "为了做这些收入，直接花掉的生产或采购成本",
    "total_assets": "公司账上全部家当，包括现金、存货和厂房",
    "total_liabilities": "公司欠别人的全部债务，含借款和应付款",
    "total_equity": "资产减负债后属于股东的账面净资产",
    "total_shares": "公司一共发行了多少股，算每股指标的分母",
    "gross_margin": "每 100 元收入扣掉直接成本还剩多少，看生意底子",
    "net_margin": "每 100 元收入最终净落袋多少，看整体赚钱效率",
    "roa": "公司每 100 元资产，一年大概能赚回多少",
    "roic": "股东和债主投进来的钱合起来，一年回报率多少",
    "roe": "股东每投 100 元，一年大概能赚回多少",
    "operating_profit": "主业本身赚到的利润，还没算利息和税",
    "deducted_net_profit": "剔除卖资产等一次性收益后的真实经营利润",
    "operating_margin": "每 100 元收入在主业层面留下多少营业利润",
    "ebitda": "不算利息、税和折旧摊销前的经营利润，便于对比负债",
    "revenue_yoy": "今年收入比去年多了还是少了，增速多少",
    "gross_profit_yoy": "毛利相比去年的变化速度，看赚钱空间趋势",
    "net_profit_yoy": "净利润相比去年的变化速度，看盈利动能",
    "deducted_net_profit_yoy": "剔除非经常损益后的利润同比，看主业是否真增长",
    "eps_yoy": "每股盈利相比去年涨了多少，兼顾股本变化",
    "total_assets_yoy": "资产规模一年扩张了多少，看是否在加码投入",
    "equity_yoy": "股东净资产一年增长了多少，看内生积累速度",
    "revenue_cagr_3y": "把近三年收入增速拉平，看平均每年长多快",
    "net_profit_cagr_5y": "把近五年利润增速拉平，看长期复利步伐",
    "debt_asset_ratio": "每 100 元资产里有多少是借来的，衡量整体杠杆",
    "current_ratio": "短期能变现的资产够不够覆盖一年内到期的债",
    "quick_ratio": "扣掉不好卖的存货后，短期资产还够不够还债",
    "cash_ratio": "手头现金单独够不够还短期债务，最保守的检验",
    "equity_multiplier": "资产是股东权益的几倍，数字越大杠杆越高",
    "interest_coverage": "赚的钱够不够付利息，倍数越高越从容",
    "interest_bearing_debt_ratio": "要付利息的债务占总资产多少，比总负债更聚焦",
    "net_debt_to_ebitda": "扣掉现金后净欠债相当于几年经营利润",
    "receivables_days": "货卖出后平均要等多少天才能把钱收回来",
    "inventory_days": "存货从入库到卖掉平均压多少天",
    "payable_days": "买了货平均能拖多少天再给供应商付款",
    "total_assets_days": "全部资产周转一圈平均需要多少天",
    "operating_cycle": "从备货到收回货款整个经营循环要多少天",
    "fixed_asset_turnover": "厂房设备每 1 元能撬动多少收入，看重资产效率",
    "free_cash_flow": "主业造血扣掉必要投入后，可自由支配的现金",
    "operating_cash_flow": "主营业务一年真正收进来的现金净额",
    "investing_cash_flow": "买设备、做投资等花出去或收回的现金净额",
    "financing_cash_flow": "借钱、还钱、分红等与股东债权人往来的现金",
    "ocf_to_revenue": "每 100 元收入能换来多少真金白银的经营现金",
    "ocf_to_net_profit": "账面 1 元利润背后对应多少经营现金流",
    "fcff": "扣除投入后可供股东和债权人共同分配的现金",
    "fcf_yield": "自由现金流相对公司市值的年化回报比例",
    "ocf_yoy": "经营现金流相比去年的增减速度",
    "eps_basic": "把净利润摊到每一股上，最常用的单股盈利",
    "eps_diluted": "考虑期权等潜在新增股份后的保守单股盈利",
    "bps": "每股对应的账面净资产，常用于算市净率",
    "undistributed_profit_per_share": "历年攒下来还没分掉的利润摊到每股是多少",
    "ocf_per_share": "每股对应的经营现金流，检验盈利含金量",
    "dividend_per_share": "一年里每股实际分到多少现金红利",
    "dividend_yield": "按当年每股分红算，相对股价的现金回报率",
    "dividend_amount": "一年总共向股东派发了多少现金红利",
    "payout_ratio": "赚到的利润里拿出多少比例分给股东",
    "dividend_yield_ttm": "按近十二个月分红算的最新现金回报率",
    "pe_ttm": "按最近一年利润算，需要多少年利润才抵得上市值",
    "pb": "股价相对每股账面资产贵了多少倍",
    "market_cap": "按当前股价算，整个公司股票值多少钱",
    "ps": "市值相当于一年收入的多少倍，适合看尚未盈利公司",
    "pcf": "市值相当于一年经营现金流的多少倍",
    "ev": "买下整个公司（含还债）需要付出的总代价",
    "ev_ebitda": "整体收购代价相当于一年经营利润的多少倍",
    "valuation_percentile": "当前估值比过去十年里百分之多少的时间更贵",
    "dupont_roe": "把 ROE 拆成利润率、周转率和杠杆，看清回报来源",
    "roe_stability": "历年 ROE 波动有多大，越小说明赚钱越稳",
}


def plain_for(key: str, fallback: str = "") -> str:
    """取指标的白话解读，未登记时退回专业定义。"""
    return PLAIN_HINTS.get(key, fallback)


def annotate_metrics(metrics: list) -> list:
    """为指标定义列表补上 ``plain`` 白话解读字段。"""
    return [dict(m, plain=plain_for(m["key"], m["description"])) for m in metrics]


def category_guides() -> list:
    """面向新手的分类导览，附各组与各类可查看/待接入统计。"""
    by_key = {m["key"]: m for m in annotate_metrics(metric_definitions())}
    guides = []
    for order, raw in enumerate(_GUIDES, start=1):
        groups = []
        ready = planned = 0
        for name, desc, keys in raw["groups"]:
            items = [by_key[k] for k in keys if k in by_key]
            group_ready = sum(1 for m in items if m["status"] == "ready")
            ready += group_ready
            planned += len(items) - group_ready
            groups.append({
                "name": name,
                "desc": desc,
                "keys": keys,
                "total": len(items),
                "ready": group_ready,
            })
        guides.append({
            "order": order,
            "category": raw["category"],
            "title": raw["title"],
            "question": raw["question"],
            "intro": raw["intro"],
            "tip": raw["tip"],
            "groups": groups,
            "total": ready + planned,
            "ready": ready,
            "planned": planned,
        })
    return guides
