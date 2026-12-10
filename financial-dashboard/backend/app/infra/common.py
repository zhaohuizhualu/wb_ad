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
