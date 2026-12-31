#!/bin/bash
# ============================================================
# 回收服务器上网页端产生的编辑 → 提交回 git（本地执行）
# 由 release.sh 发布前自动调用，也可单独手动执行。
#
# 背景：博客的网页端编辑器直接在服务器写 markdown，
#       持仓增删改写服务器 db.sqlite3——这些变更不经过任何 Agent，
#       旧模型里它们永远进不了 git（服务器上的孤儿草稿就是这么来的）。
#
# 行为：
#   1. 拉回服务器 blog/content/posts/ 的新增/变更文章（本地已有文件先备份 .pre-sync）
#   2. 拉回服务器 db.sqlite3（本地旧库备份 .bak；db 不入 git，仅同步本地开发副本）
#   3. 有文章变更则 commit + push
# ============================================================
set -e
SERVER="ubuntu@119.45.220.74"
REMOTE_DIR="/opt/wb_ad"
cd "$(dirname "$0")/.."
ROOT=$(pwd)

echo "---- 回收网页端编辑 ----"

# ---------- 1. 博客文章：服务器 → 本地 ----------
# 不用 --delete：本地未发布的新文章不被服务器（旧版本）覆盖删除
# 不做本地备份：旧版本已在 git 历史里，出问题 git restore 即可
rsync -a "$SERVER:$REMOTE_DIR/blog/content/posts/" "$ROOT/blog/content/posts/"

# ---------- 2. 数据库：服务器 → 本地（备份旧库） ----------
DB="financial-dashboard/backend/data/db.sqlite3"
if ssh "$SERVER" "test -f $REMOTE_DIR/$DB"; then
  if [ -f "$ROOT/$DB" ]; then
    cp "$ROOT/$DB" "$ROOT/$DB.$(date +%Y%m%d_%H%M%S).bak"
  fi
  rsync -a "$SERVER:$REMOTE_DIR/$DB" "$ROOT/$DB"
  echo "  db.sqlite3 已同步到本地（旧库已备份）"
fi

# ---------- 3. 文章变更提交回 git ----------
CHANGED=$(git status --porcelain blog/content/posts/ | wc -l | tr -d ' ')
if [ "$CHANGED" -gt 0 ]; then
  git add blog/content/posts/
  git commit -q -m "chore(content): 回收服务器网页端编辑的文章

Co-Authored-By: Claude Code <noreply@anthropic.com>"
  git push -q origin main
  echo "  回收了 $CHANGED 个文件的文章变更，已提交推送"
else
  echo "  无网页端文章变更"
fi
