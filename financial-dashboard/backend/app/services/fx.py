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

_CACHE_TTL = 3600  # 成功缓存 1 小时
_FAIL_TTL = 300     # 失败/部分失败 5 分钟后重试
_cache: dict = {"rates": {}, "timestamp": 0.0, "ok": False}

_DEFAULT_RATES = {"USD": 7.2, "HKD": 0.92, "CNY": 1.0}


def _fetch_cny_rate(ccy: str) -> Optional[float]:
    """抓取单币种兑 CNY 汇率；HTTP/JSON 非 success 时返回 None。"""
    try:
        data = requests.get(f"https://open.er-api.com/v6/latest/{ccy}", timeout=10).json()
        if data.get("result") != "success":
            return None
        value = (data.get("rates") or {}).get("CNY")
        return float(value) if value and float(value) > 0 else None
    except Exception as e:
        logger.warning("获取 {} 汇率失败: {}", ccy, e)
        return None


def get_exchange_rates(force: bool = False) -> dict:
    """获取实时汇率（USD/HKD -> CNY），带缓存。失败时保留旧值或回退默认。"""
    now = time.time()
    ttl = _CACHE_TTL if _cache["ok"] else _FAIL_TTL
    if not force and now - _cache["timestamp"] < ttl and _cache["rates"]:
        return _cache["rates"]

    prev = _cache["rates"] or _DEFAULT_RATES
    rates = {"CNY": 1.0}
    ok = True
    for ccy in ("USD", "HKD"):
        fetched = _fetch_cny_rate(ccy)
        if fetched is None:
            ok = False
            rates[ccy] = prev.get(ccy, _DEFAULT_RATES[ccy])
        else:
            rates[ccy] = fetched

    _cache.update({"rates": rates, "timestamp": now, "ok": ok})
    logger.info("汇率更新({}): USD={:.4f}, HKD={:.4f}", "ok" if ok else "degraded", rates["USD"], rates["HKD"])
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
