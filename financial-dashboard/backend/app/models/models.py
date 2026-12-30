from sqlalchemy import Boolean, Column, Integer, String, Float, DateTime, Text, UniqueConstraint
from sqlalchemy.sql import func, text
from app.core.database import Base


class Company(Base):
    __tablename__ = "companies"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=False)
    exchange = Column(String)
    logo_url = Column(String)
    currency = Column(String, default="CNY")
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class FinancialReport(Base):
    __tablename__ = "financial_reports"

    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, index=True, nullable=False)
    report_year = Column(Integer, nullable=False)
    report_type = Column(String, nullable=False, default="annual")  # annual/q1/q2/q3
    statement_type = Column(String, nullable=False)  # income/balance/cashflow
    item_code = Column(String, nullable=False)
    item_name = Column(String)
    value = Column(Float)
    unit = Column(String, default="元")

    __table_args__ = (
        UniqueConstraint(
            "company_id", "report_year", "report_type",
            "statement_type", "item_code",
            name="uq_financial_item"
        ),
    )


class CoreMetric(Base):
    __tablename__ = "core_metrics"

    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, index=True, nullable=False)
    report_year = Column(Integer, nullable=False)
    report_type = Column(String, nullable=False, default="annual")
    revenue = Column(Float)
    gross_profit = Column(Float)
    net_profit = Column(Float)
    gross_margin = Column(Float)  # %
    net_margin = Column(Float)   # %
    free_cash_flow = Column(Float)
    # 同比增速 (year-over-year, %)
    revenue_yoy = Column(Float)
    gross_profit_yoy = Column(Float)
    net_profit_yoy = Column(Float)
    # 环比增速 (quarter-over-quarter, %), 仅季度数据有意义
    revenue_qoq = Column(Float)
    gross_profit_qoq = Column(Float)
    net_profit_qoq = Column(Float)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    __table_args__ = (
        UniqueConstraint(
            "company_id", "report_year", "report_type",
            name="uq_core_metric"
        ),
    )


class BusinessUpdate(Base):
    """业绩速报 - 港股Q3等自愿性公告数据（东方财富API不覆盖）"""
    __tablename__ = "business_updates"

    id = Column(Integer, primary_key=True, index=True)
    company_id = Column(Integer, index=True, nullable=False)
    report_year = Column(Integer, nullable=False)
    report_period = Column(String, nullable=False)  # Q1/Q2/Q3/Q4/H1/H2
    announce_date = Column(String, nullable=False)  # 公告日期 YYYY-MM-DD
    title = Column(String, nullable=False)  # 公告标题
    summary = Column(Text)  # 摘要
    # 整体指标
    revenue_yoy_min = Column(Float)  # 收益同比下限 %
    revenue_yoy_max = Column(Float)  # 收益同比上限 %
    # 分区域数据 (JSON string)
    regions = Column(Text)  # [{"name":"中国","yoy_min":-30,"yoy_max":-25}, ...]
    # 分渠道数据 (JSON string)
    channels = Column(Text)  # [{"name":"线下","yoy_min":-10,"yoy_max":-5}, ...]
    source = Column(String)  # 数据来源
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    __table_args__ = (
        UniqueConstraint(
            "company_id", "report_year", "report_period",
            name="uq_business_update"
        ),
    )


# ======================================================================
# 以下模型由历史裸 sqlite 建表语句迁入（W1 持久化统一）。
#
# 硬约束：schema 必须与旧 DDL 完全等价——列名、类型亲和性、可空性、
# 默认值、主键自增、唯一约束。任何一处不一致都会在已有生产库上
# 静默写错值。tests/test_schema_equivalence.py 逐列锁定这一点，
# 修改这些模型前必须同时确认该测试仍然通过。
# ======================================================================


class PortfolioPosition(Base):
    """持仓。历史表名维持 portfolio（线上库已有数据，不重命名）。"""

    __tablename__ = "portfolio"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    code = Column(String, nullable=False, unique=True)
    name = Column(String, nullable=False)
    market = Column(String, nullable=False, server_default="A股")
    shares = Column(Float, nullable=False, server_default=text("0"))
    avg_cost = Column(Float)
    fee = Column(Float, server_default=text("0"))
    last_price = Column(Float)
    last_price_date = Column(String)
    notes = Column(Text)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now())


class ClosedStock(Base):
    """已清仓股票。"""

    __tablename__ = "closed_stocks"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    code = Column(String, nullable=False)
    name = Column(String, nullable=False)
    market = Column(String, nullable=False, server_default="A股")
    buy_date = Column(String)
    sell_date = Column(String)
    shares = Column(Float, nullable=False, server_default=text("0"))
    buy_price = Column(Float)
    sell_price = Column(Float)
    fee = Column(Float, server_default=text("0"))
    notes = Column(Text)
    created_at = Column(DateTime, server_default=func.now())


class ClosedOption(Base):
    """已清仓期权。"""

    __tablename__ = "closed_options"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    underlying_code = Column(String, nullable=False)
    contract_code = Column(String, nullable=False)
    market = Column(String, nullable=False, server_default="美股")
    option_type = Column(String)
    direction = Column(String)
    strike_price = Column(Float)
    open_date = Column(String)
    close_date = Column(String)
    contracts = Column(Float, nullable=False, server_default=text("0"))
    multiplier = Column(Float, server_default=text("100"))
    open_premium = Column(Float)
    close_premium = Column(Float)
    fee = Column(Float, server_default=text("0"))
    notes = Column(Text)
    created_at = Column(DateTime, server_default=func.now())


class Dividend(Base):
    """分红记录。"""

    __tablename__ = "dividends"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    code = Column(String, nullable=False)
    name = Column(String, nullable=False)
    market = Column(String, nullable=False, server_default="A股")
    shares = Column(Float, nullable=False, server_default=text("0"))
    dividend_per_share = Column(Float)
    pay_date = Column(String)
    notes = Column(Text)
    created_at = Column(DateTime, server_default=func.now())


class AccountProfit(Base):
    """账户年度收益（手动录入）。

    与 portfolio/closed_* 等按标的记录的表不同，这里是「账户级」的
    年度盈亏快照：年度 + 账户名 + 金额 + 币种。不挂在任何标的上，
    也不做自动计算——就是用户自己核对券商账单后敲进去的数。
    """

    __tablename__ = "account_profits"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    year = Column(Integer, nullable=False)
    account = Column(String, nullable=False)
    profit = Column(Float, nullable=False, server_default=text("0"))
    currency = Column(String, nullable=False, server_default="CNY")
    notes = Column(Text)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now())


class DecisionLog(Base):
    """投资决策日志。"""

    __tablename__ = "decision_logs"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    code = Column(String, nullable=False)
    name = Column(String, nullable=False)
    action = Column(String, server_default="买入")
    log_date = Column(String, nullable=False)
    thesis = Column(Text)
    valuation = Column(Text)
    sell_condition = Column(Text)
    review = Column(Text)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now())


class KlineCache(Base):
    """K 线基准值持久化缓存（可随时丢弃重建，不作为业务事实来源）。"""

    __tablename__ = "kline_cache"

    key = Column(String, primary_key=True)
    value = Column(Float)


class NewsSource(Base):
    """金融资讯监控来源：一个名字/关键词，或附加一个 RSS 地址。"""

    __tablename__ = "news_sources"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    kind = Column(String, nullable=False, server_default="人物")
    rss_url = Column(String)
    enabled = Column(Boolean, nullable=False, server_default=text("1"))
    last_fetched_at = Column(DateTime)
    created_at = Column(DateTime, server_default=func.now())


class NewsItem(Base):
    """来自某个来源的一条资讯，按 dedupe_key 全局去重。"""

    __tablename__ = "news_items"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    source_id = Column(Integer, index=True, nullable=False)
    title = Column(String, nullable=False)
    url = Column(String)
    summary = Column(Text)
    published_at = Column(String)
    dedupe_key = Column(String, unique=True, index=True, nullable=False)
    fetched_at = Column(DateTime, server_default=func.now())



class InvestmentNote(Base):
    """个股投资笔记：可关联一个股票代码，正文为自由文本。"""

    __tablename__ = "investment_notes"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    code = Column(String)
    name = Column(String)
    title = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now())


class CompanyMetricSelection(Base):
    """公司按需加载的扩展指标选择；每家公司的每条指标一行。"""

    __tablename__ = "company_metric_selections"
    __table_args__ = (
        UniqueConstraint("code", "metric_key", name="uq_company_metric_selection"),
        {"sqlite_autoincrement": True},
    )

    id = Column(Integer, primary_key=True)
    code = Column(String, nullable=False, index=True)
    metric_key = Column(String, nullable=False)
    created_at = Column(DateTime, server_default=func.now())


class MacroMarketCap(Base):
    """宏观市场年度市值与 GDP 快照（现价美元，世界银行口径）。"""

    __tablename__ = "macro_market_cap"
    __table_args__ = (
        UniqueConstraint("market", "year", name="uq_macro_market_cap"),
        {"sqlite_autoincrement": True},
    )

    id = Column(Integer, primary_key=True)
    market = Column(String, nullable=False, index=True)
    year = Column(Integer, nullable=False)
    market_cap = Column(Float, nullable=False)
    gdp = Column(Float, nullable=False)
    fetched_at = Column(DateTime, server_default=func.now())


class CompanyMetricValue(Base):
    """全站财务分析的指标值：公司 × 指标 × 年度唯一一条。

    与 ``CoreMetric`` 的区别：这里按指标 key 纵向存储，可容纳数十项候选指标，
    便于「搜索任一指标 → 跨公司对比 / 历年趋势」，而 CoreMetric 服务个股页的
    固定九列。刷新按公司整体替换，保证不会残留失效年份。
    """

    __tablename__ = "company_metric_values"
    __table_args__ = (
        UniqueConstraint(
            "company_id", "metric_key", "report_year",
            name="uq_company_metric_value",
        ),
        {"sqlite_autoincrement": True},
    )

    id = Column(Integer, primary_key=True)
    company_id = Column(Integer, index=True, nullable=False)
    metric_key = Column(String, index=True, nullable=False)
    report_year = Column(Integer, nullable=False)
    value = Column(Float, nullable=False)
    unit = Column(String, nullable=False)
    source = Column(String)
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())
