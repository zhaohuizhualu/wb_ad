"""基础设施服务：汇率获取（外部 HTTP + 缓存）。

原实现内联在 api/portfolio.py，被 api/valuation.py 反向 import 使用。
抽取到此层后，api 层可单向依赖它，消除 API 之间的横向依赖。

对外暴露：
  get_exchange_rates() -> dict   各币种兑 CNY 的汇率
  get_fx_rate(from_ccy, to_ccy)  两币种间汇率（经 CNY 中转）
"""
from __future__ import annotations

import time
from typing import Optional

import requests
from loguru import logger

_CACHE_TTL = 3600  # 1 小时
_cache: dict = {"rates": {}, "timestamp": 0.0}

_DEFAULT_RATES = {"USD": 7.2, "HKD": 0.92, "CNY": 1.0}


def get_exchange_rates(force: bool = False) -> dict:
    """获取实时汇率（USD/HKD -> CNY），带缓存。网络失败时回退默认值。"""
    now = time.time()
    if not force and now - _cache["timestamp"] < _CACHE_TTL and _cache["rates"]:
        return _cache["rates"]

    rates = {"USD": 1.0, "HKD": 1.0, "CNY": 1.0}
    try:
        resp = requests.get("https://open.er-api.com/v6/latest/USD", timeout=10)
        data = resp.json()
        if data.get("result") == "success":
            rates["USD"] = data.get("rates", {}).get("CNY", 7.2)
            resp2 = requests.get("https://open.er-api.com/v6/latest/HKD", timeout=10)
            data2 = resp2.json()
            if data2.get("result") == "success":
                rates["HKD"] = data2.get("rates", {}).get("CNY", 0.92)
    except Exception as e:
        logger.warning("获取汇率失败: {}，使用默认值", e)
        rates = dict(_DEFAULT_RATES)

    _cache["rates"] = rates
    _cache["timestamp"] = now
    logger.info("汇率更新: USD={:.4f}, HKD={:.4f}", rates["USD"], rates["HKD"])
    return rates


def get_fx_rate(from_ccy: str, to_ccy: str) -> Optional[float]:
    """两币种间汇率（经 CNY 中转）。失败返回 None。"""
    if from_ccy == to_ccy:
        return 1.0
    try:
        rates = get_exchange_rates()
        if to_ccy == "CNY":
            return rates.get(from_ccy)
        if from_ccy == "CNY":
            r = rates.get(to_ccy)
            return 1.0 / r if r else None
        r_from = rates.get(from_ccy)
        r_to = rates.get(to_ccy)
        return r_from / r_to if r_from and r_to else None
    except Exception:
        return None


def get_rates_updated_at() -> float:
    """最近一次汇率更新的 Unix 时间戳（未更新过返回 0）。"""
    return _cache["timestamp"]
