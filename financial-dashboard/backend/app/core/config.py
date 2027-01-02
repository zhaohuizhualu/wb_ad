from pathlib import Path

class Settings:
    APP_NAME = "financial-dashboard"
    API_PREFIX = "/api"
    BASE_DIR = Path(__file__).resolve().parents[2]
    DATABASE_URL = f"sqlite:///{BASE_DIR}/data/db.sqlite3"
    TARGET_COMPANIES = [
        {
            "code": "300750.SZ",
            "name": "宁德时代",
            "logo_url": "/logos/300750.SZ.svg",
            "currency": "CNY",
        },
        {
            "code": "600519.SH",
            "name": "贵州茅台",
            "logo_url": "/logos/600519.SH.svg",
            "currency": "CNY",
        },
        {
            "code": "09992.HK",
            "name": "泡泡玛特",
            "logo_url": "/logos/09992.HK.svg",
            "currency": "CNY",
        },
        {
            "code": "TSLA.O",
            "name": "特斯拉",
            "logo_url": "/logos/TSLA.O.svg",
            "currency": "USD",
        },
        {
            "code": "PDD.O",
            "name": "拼多多",
            "logo_url": "/logos/PDD.O.svg",
            "currency": "CNY",
        },
        {
            "code": "NVDA.O",
            "name": "英伟达",
            "logo_url": "/logos/NVDA.O.svg",
            "currency": "USD",
        },
        {
            "code": "AAPL.O",
            "name": "苹果",
            "logo_url": "/logos/AAPL.O.svg",
            "currency": "USD",
        },
        # 持仓中的其余公司：不在每日同步名单时，季度/年度指标只会在
        # 手动刷新时更新，「其他指标趋势」会停留在旧口径（如季度 FCF 缺失）
        {
            "code": "000858.SZ",
            "name": "五粮液",
            "currency": "CNY",
        },
        {
            "code": "600887.SH",
            "name": "伊利股份",
            "currency": "CNY",
        },
        {
            "code": "600809.SH",
            "name": "山西汾酒",
            "currency": "CNY",
        },
        {
            "code": "300357.SZ",
            "name": "我武生物",
            "currency": "CNY",
        },
        {
            "code": "603259.SH",
            "name": "药明康德",
            "logo_url": "/logos/603259.SH.svg",
            "currency": "CNY",
        },
        {
            "code": "603207.SH",
            "name": "小方制药",
            "currency": "CNY",
        },
    ]
    TZ = "Asia/Shanghai"
    UPDATE_HOUR = 6
    UPDATE_MINUTE = 0

settings = Settings()
