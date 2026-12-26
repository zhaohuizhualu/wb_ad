"""统一指标目录（领域层，纯数据规则）。

所有公司财务指标在此登记一次：
- ``default=True``：每家公司都展示的标配指标；
- ``default=False``：扩展指标，仅在适用市场（``markets``）的公司页面里按需加载；
- ``markets`` 为空表示全市场通用。

新增指标只需在这里登记，并按 ``key`` 在展示层提供对应组件，
公司页的下拉菜单与后端白名单会自动带上，不再散落硬编码。
"""

# 所有公司共同拥有的标配指标。字段与 CoreMetric 对齐。
_DEFAULT_METRICS = [
    {
        "key": "revenue",
        "label": "营业收入",
        "description": "年度营业收入",
        "unit": "currency",
        "category": "规模",
        "scope": "annual",
        "default": True,
        "markets": [],
    },
    {
        "key": "gross_profit",
        "label": "毛利润",
        "description": "营业收入减去营业成本",
        "unit": "currency",
        "category": "盈利",
        "scope": "annual",
        "default": True,
        "markets": [],
    },
    {
        "key": "net_profit",
        "label": "净利润",
        "description": "年度净利润",
        "unit": "currency",
        "category": "盈利",
        "scope": "annual",
        "default": True,
        "markets": [],
    },
    {
        "key": "gross_margin",
        "label": "毛利率",
        "description": "毛利润 ÷ 营业收入",
        "unit": "percent",
        "category": "盈利",
        "scope": "annual",
        "default": True,
        "markets": [],
    },
    {
        "key": "net_margin",
        "label": "净利率",
        "description": "净利润 ÷ 营业收入",
        "unit": "percent",
        "category": "盈利",
        "scope": "annual",
        "default": True,
        "markets": [],
    },
    {
        "key": "free_cash_flow",
        "label": "自由现金流",
        "description": "经营活动现金流净额减去资本开支",
        "unit": "currency",
        "category": "现金流",
        "scope": "annual",
        "default": True,
        "markets": [],
    },
    {
        "key": "revenue_yoy",
        "label": "营业收入同比",
        "description": "营业收入同比增长率",
        "unit": "percent",
        "category": "成长",
        "scope": "annual",
        "default": True,
        "markets": [],
    },
    {
        "key": "gross_profit_yoy",
        "label": "毛利润同比",
        "description": "毛利润同比增长率",
        "unit": "percent",
        "category": "成长",
        "scope": "annual",
        "default": True,
        "markets": [],
    },
    {
        "key": "net_profit_yoy",
        "label": "净利润同比",
        "description": "净利润同比增长率",
        "unit": "percent",
        "category": "成长",
        "scope": "annual",
        "default": True,
        "markets": [],
    },
]

# 扩展指标：只有适用市场的公司页才可通过下拉菜单加载。
_OPTIONAL_METRICS = [
    {
        "key": "dividend_yield",
        "label": "历年股息率",
        "description": "按报告年度：每股派息 ÷ 当年年末收盘价",
        "unit": "percent",
        "category": "分红",
        "scope": "annual",
        "default": False,
        "markets": ["A股"],
    },
    {
        "key": "dividend_amount",
        "label": "历年分红总额",
        "description": "按报告年度：每股派息 × 当年总股本，仅计已实施分配",
        "unit": "亿元",
        "category": "分红",
        "scope": "annual",
        "default": False,
        "markets": ["A股"],
    },
]


def _copy(metric: dict) -> dict:
    copied = dict(metric)
    copied["markets"] = list(metric.get("markets") or [])
    return copied


def all_metrics() -> list:
    """完整指标目录（标配 + 扩展），保持登记顺序。"""
    return [_copy(m) for m in _DEFAULT_METRICS + _OPTIONAL_METRICS]


def default_metrics() -> list:
    """所有公司共同展示的标配指标。"""
    return [_copy(m) for m in _DEFAULT_METRICS]


def optional_metrics() -> list:
    """全部扩展指标（不区分市场）。"""
    return [_copy(m) for m in _OPTIONAL_METRICS]


def available_optional_metrics(code: str) -> list:
    """某公司在当前市场下可加载的扩展指标。"""
    from app.domain.securities import detect_market

    market = detect_market(code or "")
    return [
        _copy(m)
        for m in _OPTIONAL_METRICS
        if not m["markets"] or market in m["markets"]
    ]


def normalize_selection(code: str, keys) -> tuple:
    """清洗某公司的扩展指标选择。

    返回 ``(有效key列表, 无效key列表)``：
    - 有效项去重并按目录顺序排列，保证持久化结果稳定；
    - 未知 key 与该市场不适用的 key 都算无效，由服务层拒绝。
    """
    available = [m["key"] for m in available_optional_metrics(code)]
    requested = []
    invalid = []
    seen = set()
    for key in keys or []:
        if not isinstance(key, str) or key not in available:
            invalid.append(key)
            continue
        if key not in seen:
            seen.add(key)
            requested.append(key)
    ordered = [key for key in available if key in seen]
    return ordered, invalid
