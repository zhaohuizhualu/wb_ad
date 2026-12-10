"""汇率服务契约测试。用 monkeypatch 隔离外部 HTTP，锁定换算规则。"""
from app.services import fx


def test_get_fx_rate_same_currency():
    assert fx.get_fx_rate("CNY", "CNY") == 1.0


def test_get_fx_rate_to_cny(monkeypatch):
    monkeypatch.setattr(fx, "get_exchange_rates", lambda: {"USD": 7.2, "HKD": 0.92, "CNY": 1.0})
    assert fx.get_fx_rate("USD", "CNY") == 7.2
    assert fx.get_fx_rate("HKD", "CNY") == 0.92


def test_get_fx_rate_from_cny(monkeypatch):
    monkeypatch.setattr(fx, "get_exchange_rates", lambda: {"USD": 7.2, "HKD": 0.92, "CNY": 1.0})
    assert abs(fx.get_fx_rate("CNY", "USD") - 1 / 7.2) < 1e-9


def test_get_fx_rate_cross(monkeypatch):
    monkeypatch.setattr(fx, "get_exchange_rates", lambda: {"USD": 7.2, "HKD": 0.92, "CNY": 1.0})
    assert abs(fx.get_fx_rate("USD", "HKD") - 7.2 / 0.92) < 1e-9


def test_get_fx_rate_failure_returns_none(monkeypatch):
    def boom():
        raise RuntimeError("network down")

    monkeypatch.setattr(fx, "get_exchange_rates", boom)
    assert fx.get_fx_rate("USD", "CNY") is None
