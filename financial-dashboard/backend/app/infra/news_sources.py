"""外部资讯抓取适配器：RSS/Atom 订阅 + 全网搜索（博查 / Serper）。

这是防腐层：只负责「从外部拿到 [{title, url, summary, published_at}]」，
不碰数据库、不做业务去重。任何上游失败都记录后返回空列表，
绝不中断整批定时任务。
"""
import os
import xml.etree.ElementTree as ET

import requests
from loguru import logger

from app.domain.news import normalize_date
from app.infra.common import UA

TIMEOUT = 12
SERPER_URL = "https://google.serper.dev/search"
BOCHA_URL = "https://api.bocha.cn/v1/web-search"


def _local(tag: str) -> str:
    """忽略 XML 命名空间，只取标签本地名。"""
    return tag.rsplit("}", 1)[-1]


def _text(node, *tags: str) -> str:
    """在子节点中按标签名取第一个非空文本。"""
    for child in node:
        if _local(child.tag) in tags and (child.text or "").strip():
            return child.text.strip()
    return ""


def _entry_to_dict(entry) -> dict:
    title = _text(entry, "title")
    url = ""
    for child in entry:
        if _local(child.tag) == "link":
            url = child.attrib.get("href", "").strip() or (child.text or "").strip()
            if url:
                break
    summary = _text(entry, "description", "summary", "content")
    date = _text(entry, "pubDate", "published", "updated", "dc:date")
    return {
        "title": title,
        "url": url,
        "summary": summary[:300],
        "published_at": normalize_date(date),
    }


def parse_feed(xml_text: str) -> list[dict]:
    """解析 RSS 2.0 与 Atom，返回标准化条目列表。"""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as exc:
        logger.warning("RSS 解析失败: {}", exc)
        return []
    items = [
        _entry_to_dict(node)
        for node in root.iter()
        if _local(node.tag) in ("item", "entry")
    ]
    return [item for item in items if item["title"] and item["url"]]


def fetch_rss(url: str) -> list[dict]:
    """拉取一个 RSS/Atom 地址；失败返回空列表。"""
    try:
        resp = requests.get(url, headers={"User-Agent": UA}, timeout=TIMEOUT)
        resp.raise_for_status()
        return parse_feed(resp.text)
    except Exception as exc:
        logger.warning("RSS 抓取失败 {}: {}", url, exc)
        return []


def search_serper(query: str, api_key: str, limit: int = 8) -> list[dict]:
    """按关键词调用 Serper Google 搜索；未配置 key 或失败返回空列表。"""
    if not api_key or not query:
        return []
    try:
        resp = requests.post(
            SERPER_URL,
            headers={"X-API-KEY": api_key, "Content-Type": "application/json"},
            json={"q": query, "num": max(1, min(limit, 20))},
            timeout=TIMEOUT,
        )
        resp.raise_for_status()
        return _parse_serper(resp.json())
    except Exception as exc:
        logger.warning("Serper 搜索失败 {}: {}", query, exc)
        return []


def _parse_serper(payload: dict) -> list[dict]:
    results = []
    for row in payload.get("organic", []):
        title = str(row.get("title") or "").strip()
        url = str(row.get("link") or "").strip()
        if not title or not url:
            continue
        results.append({
            "title": title,
            "url": url,
            "summary": str(row.get("snippet") or "").strip()[:300],
            "published_at": normalize_date(row.get("date")),
        })
    return results


def search_bocha(query: str, api_key: str, limit: int = 8) -> list[dict]:
    """按关键词调用博查 Web Search API；未配置 key 或失败返回空列表。"""
    if not api_key or not query:
        return []
    try:
        resp = requests.post(
            BOCHA_URL,
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json={
                "query": query,
                "freshness": "oneMonth",
                "summary": True,
                "count": max(1, min(limit, 50)),
            },
            timeout=TIMEOUT,
        )
        if resp.status_code != 200:
            logger.warning("博查搜索失败 {} HTTP {}: {}", query, resp.status_code, resp.text[:200])
            return []
        return _parse_bocha(resp.json())
    except Exception as exc:
        logger.warning("博查搜索失败 {}: {}", query, exc)
        return []


def _parse_bocha(payload: dict) -> list[dict]:
    if not isinstance(payload, dict):
        return []
    code = payload.get("code")
    if code is not None and str(code) != "200":
        logger.warning("博查搜索返回异常 code={} msg={}", code, payload.get("msg") or payload.get("message"))
        return []
    container = payload.get("data") if isinstance(payload.get("data"), dict) else payload
    web_pages = container.get("webPages") if isinstance(container.get("webPages"), dict) else {}
    results = []
    for row in web_pages.get("value") or []:
        title = str(row.get("name") or row.get("title") or "").strip()
        url = str(row.get("url") or "").strip()
        if not title or not url:
            continue
        summary = str(row.get("snippet") or row.get("summary") or "").strip()[:300]
        published = row.get("datePublished") or row.get("dateLastCrawled")
        results.append({
            "title": title,
            "url": url,
            "summary": summary,
            "published_at": normalize_date(published),
        })
    return results


def serper_api_key() -> str:
    """从环境变量读取 Serper key，绝不落库或下发到前端。"""
    return os.environ.get("SERPER_API_KEY", "").strip()


def bocha_api_key() -> str:
    """从环境变量读取博查 key，绝不落库或下发到前端。"""
    return os.environ.get("BOCHA_API_KEY", "").strip()


def search_enabled() -> bool:
    """是否配置了任一全网搜索服务（博查或 Serper）。"""
    return bool(bocha_api_key() or serper_api_key())


def search_web(query: str, limit: int = 8) -> list[dict]:
    """统一全网搜索入口：优先使用博查，其次回退到 Serper。"""
    bocha_key = bocha_api_key()
    if bocha_key:
        return search_bocha(query, bocha_key, limit=limit)
    serper_key = serper_api_key()
    if serper_key:
        return search_serper(query, serper_key, limit=limit)
    return []
