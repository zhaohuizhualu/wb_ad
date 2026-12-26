"""金融资讯归一化 / 去重 / 排序的纯函数契约。"""
from app.domain.news import (
    VALID_KINDS,
    dedupe_key,
    normalize_date,
    normalize_item,
    sort_items,
    unique_items,
)


def test_valid_kinds():
    assert set(VALID_KINDS) == {"人物", "播客频道", "财经媒体", "话题关键词"}


def test_dedupe_key_prefers_url():
    a = dedupe_key("https://example.com/1", "标题 A")
    assert dedupe_key("https://example.com/1", "另一个标题") == a
    assert dedupe_key("https://example.com/2", "标题 A") != a
    assert dedupe_key("", "标题 A") == dedupe_key("", "标题 A")


def test_normalize_item_trims_and_defaults():
    item = normalize_item(
        {
            "title": "  标题  ",
            "url": " https://example.com/1 ",
            "summary": None,
            "published_at": "2026-12-26",
        },
        source_id=3,
    )
    assert item["title"] == "标题"
    assert item["url"] == "https://example.com/1"
    assert item["summary"] == ""
    assert item["published_at"] == "2026-12-26"
    assert item["source_id"] == 3
    assert item["dedupe_key"] == dedupe_key("https://example.com/1", "标题")


def test_unique_items_keeps_first_by_dedupe_key():
    items = [
        {"dedupe_key": "k1", "title": "第一条"},
        {"dedupe_key": "k1", "title": "重复"},
        {"dedupe_key": "k2", "title": "第二条"},
    ]
    assert [i["title"] for i in unique_items(items)] == ["第一条", "第二条"]


def test_sort_items_by_published_at_desc():
    items = [
        {"published_at": "2026-12-20", "title": "旧"},
        {"published_at": "2026-12-26", "title": "新"},
        {"published_at": "", "title": "未知"},
    ]
    assert [i["title"] for i in sort_items(items)] == ["新", "旧", "未知"]


def test_normalize_date_formats():
    assert normalize_date("2026-12-26T10:20:30Z") == "2026-12-26 10:20:30"
    assert normalize_date("Fri, 25 Dec 2026 08:00:00 GMT") == "2026-12-25 08:00:00"
    assert normalize_date("2026-12-24") == "2026-12-24 00:00:00"
    assert normalize_date("") == ""
    assert normalize_date(None) == ""
