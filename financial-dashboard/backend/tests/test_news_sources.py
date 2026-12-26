"""RSS/Atom 与 Serper 解析器契约（不依赖外网）。"""
from app.infra.news_sources import _parse_serper, parse_feed, serper_api_key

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


def test_serper_api_key_from_env(monkeypatch):
    monkeypatch.setenv("SERPER_API_KEY", "  test-key  ")
    assert serper_api_key() == "test-key"
    monkeypatch.delenv("SERPER_API_KEY")
    assert serper_api_key() == ""
