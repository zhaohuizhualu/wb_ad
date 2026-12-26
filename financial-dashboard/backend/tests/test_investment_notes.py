"""投资笔记 API 契约：CRUD、字段校验、按个股筛选与排序。"""
BASE = "/api/investment-notes"


def _note(**over):
    data = {
        "code": "600519.SH",
        "name": "贵州茅台",
        "title": "茅台笔记",
        "content": "关注渠道库存与批价。",
    }
    data.update(over)
    return data


def test_create_list_update_delete_note(client):
    created = client.post(BASE, json=_note())
    assert created.status_code == 200
    nid = created.json()["id"]

    listed = client.get(BASE).json()
    row = next(n for n in listed if n["id"] == nid)
    assert row["title"] == "茅台笔记"
    assert row["code"] == "600519.SH"
    assert row["name"] == "贵州茅台"
    assert row["content"] == "关注渠道库存与批价。"
    assert row["created_at"] and row["updated_at"]

    updated = client.put(f"{BASE}/{nid}", json={"title": "茅台笔记（更新）", "content": "补充：直营占比提升"})
    assert updated.status_code == 200
    row = next(n for n in client.get(BASE).json() if n["id"] == nid)
    assert row["title"] == "茅台笔记（更新）"
    assert row["content"] == "补充：直营占比提升"

    deleted = client.delete(f"{BASE}/{nid}")
    assert deleted.status_code == 200
    assert all(n["id"] != nid for n in client.get(BASE).json())


def test_code_optional_and_normalized(client):
    nid = client.post(BASE, json=_note(code="aapl", name="苹果")).json()["id"]
    row = next(n for n in client.get(BASE).json() if n["id"] == nid)
    assert row["code"] == "AAPL"

    free = client.post(BASE, json={"title": "行业随笔", "content": "不关联个股"}).json()["id"]
    row = next(n for n in client.get(BASE).json() if n["id"] == free)
    assert row["code"] is None
    assert row["name"] is None


def test_required_fields_rejected(client):
    assert client.post(BASE, json=_note(title="   ")).status_code == 400
    assert client.post(BASE, json=_note(content="")).status_code == 400

    nid = client.post(BASE, json=_note()).json()["id"]
    assert client.put(f"{BASE}/{nid}", json={"title": "  "}).status_code == 400
    assert client.put(f"{BASE}/{nid}", json={"content": ""}).status_code == 400


def test_filter_by_code(client):
    client.post(BASE, json=_note(code="600519.SH", name="贵州茅台", title="茅台笔记"))
    client.post(BASE, json=_note(code="aapl", name="苹果", title="苹果笔记"))
    client.post(BASE, json={"title": "行业随笔", "content": "宏观"})

    ms = client.get(f"{BASE}?code=600519.SH").json()
    assert [n["title"] for n in ms] == ["茅台笔记"]

    aapl = client.get(f"{BASE}?code=aapl").json()
    assert [n["title"] for n in aapl] == ["苹果笔记"]

    assert len(client.get(BASE).json()) == 3


def test_list_newest_first(client):
    client.post(BASE, json=_note(title="第一则"))
    client.post(BASE, json=_note(title="第二则"))
    titles = [n["title"] for n in client.get(BASE).json()]
    assert titles == ["第二则", "第一则"]


def test_missing_note_returns_404(client):
    assert client.put(f"{BASE}/9999", json={"title": "不存在"}).status_code == 404
    assert client.delete(f"{BASE}/9999").status_code == 404


def test_update_without_fields_rejected(client):
    nid = client.post(BASE, json=_note()).json()["id"]
    assert client.put(f"{BASE}/{nid}", json={}).status_code == 400
