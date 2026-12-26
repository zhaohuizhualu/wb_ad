"""博客最新文章摘要。

只读取 frontmatter，不引入 yaml 依赖（元数据格式简单、稳定）。
路径可由调用方注入，默认指向仓库根的 blog/content/posts。
"""
import re
from pathlib import Path

from app.core.config import settings

DEFAULT_POSTS_DIR = Path(settings.BASE_DIR).parents[1] / "blog" / "content" / "posts"


def _frontmatter_value(raw: str, key: str) -> str:
    match = re.search(rf"^{key}:\s*(.+)$", raw, re.MULTILINE)
    if not match:
        return ""
    return match.group(1).strip().strip("'\"").strip()


def _read_post(path: Path) -> dict:
    raw = path.read_text(encoding="utf-8", errors="ignore")
    head = raw.split("---", 2)[1] if raw.startswith("---") and raw.count("---") >= 2 else ""
    slug = path.stem
    return {
        "slug": slug,
        "title": _frontmatter_value(head, "title") or slug,
        "date": _frontmatter_value(head, "date")[:10],
        "url": f"/blog/post/{slug}",
    }


def list_latest_posts(posts_dir: Path = None, limit: int = 3) -> list[dict]:
    """按日期倒序返回最新 limit 篇顶层 md 文章。"""
    folder = Path(posts_dir) if posts_dir else DEFAULT_POSTS_DIR
    if not folder.is_dir():
        return []
    files = [p for p in folder.glob("*.md") if p.is_file()]
    posts = sorted((_read_post(p) for p in files), key=lambda x: x["date"], reverse=True)
    return posts[:max(1, limit)]
