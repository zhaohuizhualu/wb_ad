"""金融资讯的归一化、去重与排序（零 I/O 纯函数）。"""
import hashlib
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any, Iterable

VALID_KINDS = ("人物", "播客频道", "财经媒体", "话题关键词")


def normalize_date(raw: Any) -> str:
    """把 RSS / 搜索 API 的异构时间归一化为 'YYYY-MM-DD HH:MM:SS'，不可解析返回空串。"""
    if not raw:
        return ""
    text = str(raw).strip()
    for parser in (_parse_iso, _parse_rfc2822):
        result = parser(text)
        if result:
            return result
    return ""


def _parse_iso(text: str) -> str:
    try:
        dt = datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return ""
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt.strftime("%Y-%m-%d %H:%M:%S")


def _parse_rfc2822(text: str) -> str:
    try:
        dt = parsedate_to_datetime(text)
    except (TypeError, ValueError):
        return ""
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt.strftime("%Y-%m-%d %H:%M:%S")


def dedupe_key(url: str, title: str) -> str:
    """URL 优先（去掉 query/fragment）作为稳定键，缺 URL 时回退到标题。"""
    basis = (url or "").split("#")[0].split("?")[0].strip() or (title or "").strip()
    return hashlib.sha1(basis.encode("utf-8")).hexdigest()


def normalize_item(raw: dict[str, Any], source_id: int = 0) -> dict[str, Any]:
    """把 RSS / 搜索 API 的异构条目归一化为统一形状。"""
    title = str(raw.get("title") or "").strip()
    url = str(raw.get("url") or "").strip()
    summary = str(raw.get("summary") or "").strip()
    published_at = str(raw.get("published_at") or "").strip()
    return {
        "title": title,
        "url": url,
        "summary": summary,
        "published_at": published_at,
        "source_id": source_id,
        "dedupe_key": dedupe_key(url, title),
    }


def unique_items(items: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    """按 dedupe_key 去重，保留首次出现的条目，保持原顺序。"""
    seen: set[str] = set()
    result: list[dict[str, Any]] = []
    for item in items:
        key = item.get("dedupe_key")
        if key in seen:
            continue
        seen.add(key)
        result.append(item)
    return result


def sort_items(items: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    """按发布时间倒序；时间缺失的排在最后。ISO 字符串的字典序即时间序。"""
    return sorted(items, key=lambda i: i.get("published_at") or "", reverse=True)
