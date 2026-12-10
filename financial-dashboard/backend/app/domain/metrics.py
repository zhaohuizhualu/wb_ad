"""增速计算（同比 / 环比共用同一口径）。

原来 `_safe_yoy` 与 `_safe_qoq` 是两份逐字相同的实现，合并为一个函数：
分母取绝对值，保证「亏损扩大到亏损更大」时符号符合直觉（负增长）。
"""


def growth_rate(current, previous):
    """(本期 - 上期) / |上期| × 100。任一侧缺失或上期为 0 时无意义，返回 None。"""
    if current is None or previous is None or previous == 0:
        return None
    return round((current - previous) / abs(previous) * 100, 2)
