"""RSS/Atom 与全网搜索（博查 / Serper）解析器契约（不依赖外网）。"""
from unittest.mock import patch

from app.infra.news_sources import (
    _parse_bocha,
    _parse_serper,
    bocha_api_key,
    parse_feed,
    search_enabled,
    search_web,
    serper_api_key,
)

RSS = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Demo</title>
  <item>
    <title>播客新一期</title>
    <link>https://pod.example/ep1</link>
    <description>聊聊财报</description>
    <pubDate>Fri, 25 Dec 2026 08:00:00 GMT</pubDate>
  </item>
</channel></rss>"""

ATOM = """<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>市场观察</title>
    <link href="https://news.example/a"/>
    <summary>资金流向</summary>
    <published>2026-12-26T10:20:30Z</published>
  </entry>
</feed>"""


def test_parse_rss():
    rows = parse_feed(RSS)
    assert len(rows) == 1
    assert rows[0]["title"] == "播客新一期"
    assert rows[0]["url"] == "https://pod.example/ep1"
    assert rows[0]["published_at"] == "2026-12-25 08:00:00"


def test_parse_atom():
    rows = parse_feed(ATOM)
    assert len(rows) == 1
    assert rows[0]["url"] == "https://news.example/a"
    assert rows[0]["published_at"] == "2026-12-26 10:20:30"


def test_parse_feed_invalid_xml():
    assert parse_feed("<not xml") == []


def test_parse_serper():
    rows = _parse_serper({
        "organic": [
            {"title": "人物访谈", "link": "https://x.com/1", "snippet": "谈利率", "date": "2 days ago"},
            {"title": "缺链接", "link": ""},
        ]
    })
    assert len(rows) == 1
    assert rows[0]["title"] == "人物访谈"
    assert rows[0]["summary"] == "谈利率"


def test_parse_bocha_wrapped_and_flat():
    wrapped = {
        "code": 200,
        "data": {
            "webPages": {
                "value": [
                    {
                        "name": "黄仁勋最新演讲",
                        "url": "https://news.example/jensen",
                        "snippet": "谈算力趋势",
                        "datePublished": "2026-12-26T08:00:00+08:00",
                    },
                    {"name": "缺链接", "url": ""},
                ]
            }
        },
    }
    rows = _parse_bocha(wrapped)
    assert len(rows) == 1
    assert rows[0]["title"] == "黄仁勋最新演讲"
    assert rows[0]["url"] == "https://news.example/jensen"
    assert rows[0]["summary"] == "谈算力趋势"
    assert rows[0]["published_at"] == "2026-12-26 00:00:00"

    flat = {
        "webPages": {
            "value": [{"name": "马斯克动态", "url": "https://news.example/musk", "summary": "星舰发射"}]
        }
    }
    assert len(_parse_bocha(flat)) == 1
    assert _parse_bocha(flat)[0]["summary"] == "星舰发射"


def test_parse_bocha_error_code():
    assert _parse_bocha({"code": 403, "msg": "quota exceeded"}) == []


def test_serper_api_key_from_env(monkeypatch):
    monkeypatch.setenv("SERPER_API_KEY", "  test-key  ")
    assert serper_api_key() == "test-key"
    monkeypatch.delenv("SERPER_API_KEY")
    assert serper_api_key() == ""


def test_bocha_api_key_and_search_enabled(monkeypatch):
    monkeypatch.delenv("BOCHA_API_KEY", raising=False)
    monkeypatch.delenv("SERPER_API_KEY", raising=False)
    assert bocha_api_key() == ""
    assert search_enabled() is False

    monkeypatch.setenv("BOCHA_API_KEY", "  sk-test  ")
    assert bocha_api_key() == "sk-test"
    assert search_enabled() is True


def test_search_web_prefers_bocha_then_serper(monkeypatch):
    monkeypatch.setenv("BOCHA_API_KEY", "b-key")
    monkeypatch.setenv("SERPER_API_KEY", "s-key")
    with patch("app.infra.news_sources.search_bocha", return_value=[{"title": "b"}]) as mb, \
         patch("app.infra.news_sources.search_serper", return_value=[{"title": "s"}]) as ms:
        assert search_web("黄仁勋") == [{"title": "b"}]
        mb.assert_called_once_with("黄仁勋", "b-key", limit=8)
        ms.assert_not_called()

    monkeypatch.delenv("BOCHA_API_KEY", raising=False)
    with patch("app.infra.news_sources.search_bocha") as mb, \
         patch("app.infra.news_sources.search_serper", return_value=[{"title": "s"}]) as ms:
        assert search_web("黄仁勋") == [{"title": "s"}]
        mb.assert_not_called()
        ms.assert_called_once_with("黄仁勋", "s-key", limit=8)
