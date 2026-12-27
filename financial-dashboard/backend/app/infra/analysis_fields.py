"""东财三市场主指标原始字段 → 全站指标 key 的映射表（纯数据）。

字段口径差异全部封闭在此（见 ADR 0022）：
- A 股主指标接口为 RPT_F10_FINANCE_MAINFINADATA（165 字段，年报累计口径）；
- 港股为 RPT_HKF10_FN_MAININDICATOR（89 字段，总资产周转单位为「次」）；
- 美股为 RPT_USF10_FN_GMAININDICATOR（49 字段，财年取自 REPORT_TYPE）。

每项格式为 ``metric_key: (东财字段名, 换算规则)``。
换算规则见 ``SCALES``；不同市场的同名指标在此统一到目录声明的单位。
"""

SCALES = ("identity", "to_percent", "to_yi", "365_div")

A_SHARE = {
    "revenue": ("TOTALOPERATEREVE", "identity"),
    "gross_profit": ("MLR", "identity"),
    "net_profit": ("PARENTNETPROFIT", "identity"),
    "gross_margin": ("XSMLL", "identity"),
    "net_margin": ("XSJLL", "identity"),
    "roe": ("ROEJQ", "identity"),
    "roa": ("ZZCJLL", "identity"),
    "roic": ("ROIC", "identity"),
    "operating_profit": ("OPERATE_PROFIT_PK", "identity"),
    "deducted_net_profit": ("KCFJCXSYJLR", "identity"),
    "revenue_yoy": ("TOTALOPERATEREVETZ", "identity"),
    "net_profit_yoy": ("PARENTNETPROFITTZ", "identity"),
    "deducted_net_profit_yoy": ("KCFJCXSYJLRTZ", "identity"),
    "eps_yoy": ("EPSJBTZ", "identity"),
    "total_assets_yoy": ("TA_YOYRATIO_PK", "identity"),
    "equity_yoy": ("EQUITY_YOYRATIO_PK", "identity"),
    "debt_asset_ratio": ("ZCFZL", "identity"),
    "current_ratio": ("LD", "identity"),
    "quick_ratio": ("GUARD_SPEED_RATIO", "identity"),
    "cash_ratio": ("CASH_RATIO", "identity"),
    "equity_multiplier": ("QYCS", "identity"),
    "interest_coverage": ("INTSTCOVRATE", "identity"),
    "interest_bearing_debt_ratio": ("INTEREST_DEBT_RATIO", "identity"),
    "receivables_days": ("YSZKZZTS", "identity"),
    "inventory_days": ("CHZZTS", "identity"),
    "payable_days": ("PAYABLE_TDAYS", "identity"),
    "total_assets_days": ("ZZCZZTS", "identity"),
    "operating_cycle": ("OPERATE_CYCLE", "identity"),
    "fixed_asset_turnover": ("FIXED_ASSET_TR", "identity"),
    "total_assets": ("TOTAL_ASSETS_PK", "identity"),
    "total_liabilities": ("LIABILITY", "identity"),
    "total_equity": ("TOTAL_EQUITY_PK", "identity"),
    "total_shares": ("TOTAL_SHARE", "to_yi"),
    "eps_basic": ("EPSJB", "identity"),
    "eps_diluted": ("EPSXS", "identity"),
    "bps": ("BPS", "identity"),
    "undistributed_profit_per_share": ("MGWFPLR", "identity"),
    "ocf_per_share": ("MGJYXJJE", "identity"),
    "operating_cash_flow": ("NETCASH_OPERATE_PK", "identity"),
    "investing_cash_flow": ("NETCASH_INVEST_PK", "identity"),
    "financing_cash_flow": ("NETCASH_FINANCE_PK", "identity"),
    "ocf_to_revenue": ("JYXJLYYSR", "to_percent"),
    "ocf_to_net_profit": ("NCO_NETPROFIT", "identity"),
    "fcff": ("FCFF_FORWARD", "identity"),
}

HK = {
    "revenue": ("OPERATE_INCOME", "identity"),
    "gross_profit": ("GROSS_PROFIT", "identity"),
    "net_profit": ("HOLDER_PROFIT", "identity"),
    "gross_margin": ("GROSS_PROFIT_RATIO", "identity"),
    "net_margin": ("NET_PROFIT_RATIO", "identity"),
    "roe": ("ROE_AVG", "identity"),
    "roa": ("ROA", "identity"),
    "roic": ("ROIC_YEARLY", "identity"),
    "operating_profit": ("OPERATE_PROFIT", "identity"),
    "revenue_yoy": ("OPERATE_INCOME_YOY", "identity"),
    "net_profit_yoy": ("HOLDER_PROFIT_YOY", "identity"),
    "debt_asset_ratio": ("DEBT_ASSET_RATIO", "identity"),
    "current_ratio": ("CURRENT_RATIO", "identity"),
    "equity_multiplier": ("EQUITY_MULTIPLIER", "identity"),
    "receivables_days": ("ACCOUNTS_RECE_TDAYS", "identity"),
    "inventory_days": ("INVENTORY_TDAYS", "identity"),
    "total_assets_days": ("TOTAL_ASSETS_TDAYS", "365_div"),
    "total_assets": ("TOTAL_ASSETS", "identity"),
    "total_liabilities": ("TOTAL_LIABILITIES", "identity"),
    "total_equity": ("TOTAL_PARENT_EQUITY", "identity"),
    "total_shares": ("ISSUED_COMMON_SHARES", "to_yi"),
    "eps_basic": ("BASIC_EPS", "identity"),
    "eps_diluted": ("DILUTED_EPS", "identity"),
    "bps": ("BPS", "identity"),
    "dividend_per_share": ("DPS_HKD", "identity"),
    "operating_cash_flow": ("NETCASH_OPERATE", "identity"),
    "investing_cash_flow": ("NETCASH_INVEST", "identity"),
    "financing_cash_flow": ("NETCASH_FINANCE", "identity"),
    "ocf_to_revenue": ("OCF_SALES", "identity"),
    "pe_ttm": ("PE_TTM", "identity"),
    "pb": ("PB_TTM", "identity"),
    "market_cap": ("TOTAL_MARKET_CAP", "to_yi"),
}

US = {
    "revenue": ("OPERATE_INCOME", "identity"),
    "gross_profit": ("GROSS_PROFIT", "identity"),
    "net_profit": ("PARENT_HOLDER_NETPROFIT", "identity"),
    "gross_margin": ("GROSS_PROFIT_RATIO", "identity"),
    "net_margin": ("NET_PROFIT_RATIO", "identity"),
    "roe": ("ROE_AVG", "identity"),
    "roa": ("ROA", "identity"),
    "revenue_yoy": ("OPERATE_INCOME_YOY", "identity"),
    "net_profit_yoy": ("PARENT_HOLDER_NETPROFIT_YOY", "identity"),
    "eps_yoy": ("BASIC_EPS_YOY", "identity"),
    "debt_asset_ratio": ("DEBT_ASSET_RATIO", "identity"),
    "current_ratio": ("CURRENT_RATIO", "identity"),
    "quick_ratio": ("SPEED_RATIO", "identity"),
    "receivables_days": ("ACCOUNTS_RECE_TDAYS", "identity"),
    "inventory_days": ("INVENTORY_TDAYS", "identity"),
    "total_assets_days": ("TOTAL_ASSETS_TDAYS", "identity"),
    "eps_basic": ("BASIC_EPS", "identity"),
    "eps_diluted": ("DILUTED_EPS", "identity"),
}

FIELD_MAPS = {"A股": A_SHARE, "港股": HK, "美股": US}
