"""金融资讯 API 契约：来源管理、双引擎抓取、去重与筛选。"""
from unittest.mock import patch

BASE = "/api/news"


def _source(name="某经济学家", kind="人物", rss_url=None, enabled=True):
    return {"name": name, "kind": kind, "rss_url": rss_url, "enabled": enabled}


def test_add_list_and_delete_source(client):
    created = client.post(f"{BASE}/sources", json=_source())
    assert created.status_code == 200
    sid = created.json()["id"]

    listed = client.get(f"{BASE}/sources").json()
    assert any(s["id"] == sid and s["name"] == "某经济学家" for s in listed)

    deleted = client.delete(f"{BASE}/sources/{sid}")
    assert deleted.status_code == 200
    assert all(s["id"] != sid for s in client.get(f"{BASE}/sources").json())


def test_toggle_source_enabled(client):
    sid = client.post(f"{BASE}/sources", json=_source()).json()["id"]
    updated = client.put(f"{BASE}/sources/{sid}", json={"enabled": False})
    assert updated.status_code == 200
    row = next(s for s in client.get(f"{BASE}/sources").json() if s["id"] == sid)
    assert row["enabled"] is False


def test_invalid_kind_rejected(client):
    resp = client.post(f"{BASE}/sources", json=_source(kind="非法类型"))
    assert resp.status_code == 400


def test_empty_name_rejected(client):
    resp = client.post(f"{BASE}/sources", json=_source(name="   "))
    assert resp.status_code == 400


def test_update_invalid_kind_returns_400_with_kind_in_detail(client):
    """回归：update_source 曾把 data["kind"] 误写成 data[kind]（NameError → 500）。"""
    sid = client.post(f"{BASE}/sources", json=_source()).json()["id"]
    resp = client.put(f"{BASE}/sources/{sid}", json={"kind": "非法类型"})
    assert resp.status_code == 400
    assert "非法类型" in resp.json()["detail"]


def test_refresh_dedupes_and_serves_items(client):
    sid = client.post(f"{BASE}/sources", json=_source(rss_url="https://feed.example/rss")).json()["id"]
    rows = [
        {"title": "头条 A", "url": "https://a.com/1", "summary": "摘要", "published_at": "2026-12-26 09:00:00"},
        {"title": "头条 A 改标题", "url": "https://a.com/1", "summary": "重复", "published_at": "2026-12-26 09:00:00"},
        {"title": "头条 B", "url": "https://b.com/2", "summary": "另一条", "published_at": "2026-12-25 10:00:00"},
    ]
    with patch("app.services.news.fetch_for_source", return_value=rows) as mocked:
        result = client.post(f"{BASE}/refresh").json()
    assert mocked.call_count == 1
    assert result["inserted"] == 2

    items = client.get(f"{BASE}/items").json()
    assert len(items) == 2
    assert items[0]["title"] == "头条 A"
    assert items[0]["published_at"] >= items[1]["published_at"]

    # 再刷一次不产生重复
    with patch("app.services.news.fetch_for_source", return_value=rows):
        again = client.post(f"{BASE}/refresh").json()
    assert again["inserted"] == 0
    assert len(client.get(f"{BASE}/items").json()) == 2


def test_items_filter_by_source_and_kind(client):
    a = client.post(f"{BASE}/sources", json=_source(name="人物甲", kind="人物")).json()["id"]
    b = client.post(f"{BASE}/sources", json=_source(name="播客乙", kind="播客频道", rss_url="https://p.example/rss")).json()["id"]
    with patch("app.services.news.fetch_for_source", side_effect=lambda s: (
        [{"title": "人物消息", "url": "https://a.com/1", "published_at": "2026-12-26 09:00:00"}]
        if s.id == a else
        [{"title": "播客新集", "url": "https://b.com/1", "published_at": "2026-12-26 10:00:00"}]
    )):
        client.post(f"{BASE}/refresh")

    assert len(client.get(f"{BASE}/items?source_id={a}").json()) == 1
    assert len(client.get(f"{BASE}/items?kind=播客频道").json()) == 1
    assert client.get(f"{BASE}/items?kind=播客频道").json()[0]["title"] == "播客新集"


def test_disabled_source_is_skipped(client):
    sid = client.post(f"{BASE}/sources", json=_source(enabled=False)).json()["id"]
    with patch("app.services.news.fetch_for_source") as mocked:
        client.post(f"{BASE}/refresh")
    mocked.assert_not_called()


def test_status_reports_search_disabled_on_fresh_db(client, monkeypatch):
    monkeypatch.delenv("BOCHA_API_KEY", raising=False)
    monkeypatch.delenv("SERPER_API_KEY", raising=False)
    status = client.get(f"{BASE}/status").json()
    assert status == {
        "search_enabled": False,
        "item_count": 0,
        "last_fetched_at": None,
    }


def test_status_reports_search_enabled_and_item_count(client, monkeypatch):
    monkeypatch.setenv("SERPER_API_KEY", "test-key")
    client.post(f"{BASE}/sources", json=_source(rss_url="https://feed.example/rss"))
    rows = [
        {"title": "头条 A", "url": "https://a.com/1", "published_at": "2026-12-26 09:00:00"},
        {"title": "头条 B", "url": "https://b.com/2", "published_at": "2026-12-25 10:00:00"},
    ]
    with patch("app.services.news.fetch_for_source", return_value=rows):
        client.post(f"{BASE}/refresh")

    status = client.get(f"{BASE}/status").json()
    assert status["search_enabled"] is True
    assert status["item_count"] == 2
    assert status["last_fetched_at"]


def test_status_reports_search_enabled_with_bocha_key(client, monkeypatch):
    monkeypatch.setenv("BOCHA_API_KEY", "sk-test")
    monkeypatch.delenv("SERPER_API_KEY", raising=False)
    status = client.get(f"{BASE}/status").json()
    assert status["search_enabled"] is True
