#!/bin/bash
# ============================================================
# 本地 -> 服务器：只同步 git 管不了的部分
#
# 职责分工：
#   代码/文章/图片 -> git push（在本地执行）+ 服务器 git pull
#   运行时数据     -> 本脚本（db.sqlite3）
#   ai-news 视频   -> 本脚本（体积大且不可压缩，禁止入 git；
#                     server_update.sh 会同步 content/videos ->
#                     frontend/public/videos 供 Next.js 播放）
#
# 注意：db.sqlite3 是"本地 -> 服务器"单向覆盖。
#       如果服务器上有更新的数据（比如你在服务器上加了持仓），
#       请先反向备份：./deploy/server_pull_data.sh
# ============================================================
set -e

SERVER="ubuntu@119.45.220.74"
REMOTE_DIR="/opt/wb_ad"

cd "$(dirname "$0")/.."

echo "========================================"
echo "  上传运行时数据/视频到 $SERVER"
echo "========================================"

STEP=0

if [ -f financial-dashboard/backend/data/db.sqlite3 ]; then
  STEP=$((STEP+1))
  echo "[$STEP/2] 上传 db.sqlite3..."
  rsync -avz financial-dashboard/backend/data/db.sqlite3 \
    $SERVER:$REMOTE_DIR/financial-dashboard/backend/data/db.sqlite3
else
  echo "本地数据库不存在，跳过"
fi

if [ -d blog/content/videos ] && [ -n "$(ls -A blog/content/videos 2>/dev/null)" ]; then
  STEP=$((STEP+1))
  echo "[$STEP/2] 上传 ai-news 视频 (rsync, 不压缩)..."
  rsync -a blog/content/videos/ \
    $SERVER:$REMOTE_DIR/blog/content/videos/
else
  echo "本地无视频文件，跳过"
fi

echo ""
echo "完成。代码更新请在服务器上执行："
echo "  ssh $SERVER"
echo "  $REMOTE_DIR/deploy/server_update.sh"
