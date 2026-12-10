"""外部接口共用的小工具：请求头与数值解析。

刻意保持极小：这里只放「多个适配器都要用、且无业务含义」的东西。
"""
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")

EASTMONEY_HEADERS = {
    "User-Agent": UA,
    "Referer": "https://quote.eastmoney.com/",
}

TENCENT_HEADERS = {
    "User-Agent": UA,
    "Referer": "https://gu.qq.com/",
}


def keep_latest_by_date(by_year: dict, year: int, row: dict, date_key: str = "REPORT_DATE") -> None:
    """按日期保留同一财年最新的一条记录（就地更新 by_year）。

    东财按日期降序返回，但「降序」不是契约——如果上游顺序变化，
    直接赋值会让旧记录覆盖新记录。所有「同财年多份」的归集统一走这里，
    保证口径一致（见 ADR 0004 缺陷 4）。
    """
    existing = by_year.get(year)
    if existing is None or (row.get(date_key) or "") > (existing.get(date_key) or ""):
        by_year[year] = row


def num(value) -> "float | None":
    """把上游返回的字符串数值转成 float；无法转换时返回 None（不抛错）。

    上游对缺失值既可能给 null 也可能给 "" 或 "--"，统一归一为 None。
    """
    if value is None:
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None
