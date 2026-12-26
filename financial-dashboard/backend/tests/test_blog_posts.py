"""博客最新文章摘要：读取 frontmatter 并按日期倒序取前 N 篇。"""
from app.services.blog_posts import list_latest_posts


def _write_post(folder, slug, title, date, tags="[]"):
    (folder / f"{slug}.md").write_text(
        f"---\ntitle: {title}\ndate: '{date}'\ntags: {tags}\n---\n\n# 正文\n",
        encoding="utf-8",
    )


def test_list_latest_posts_sorted_and_limited(tmp_path):
    _write_post(tmp_path, "old", "旧文章", "2026-10-01")
    _write_post(tmp_path, "new", "新文章", "2026-12-26")
    _write_post(tmp_path, "mid", "中间文章", "2026-11-15")
    # 子目录（ai-news）不应混入
    sub = tmp_path / "ai-news"
    sub.mkdir()
    _write_post(sub, "daily", "每日资讯", "2026-12-27")

    posts = list_latest_posts(tmp_path, limit=2)
    assert [p["title"] for p in posts] == ["新文章", "中间文章"]
    assert posts[0]["slug"] == "new"
    assert posts[0]["date"] == "2026-12-26"
    assert posts[0]["url"] == "/blog/post/new"


def test_list_latest_posts_missing_dir(tmp_path):
    assert list_latest_posts(tmp_path / "不存在", limit=3) == []
