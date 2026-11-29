#!/bin/bash
# ============================================================
# 本地 -> 服务器：只同步运行时数据（git 管不了的部分）
#
# 职责分工：
#   代码/文章/图片 -> git push（在本地执行）+ 服务器 git pull
#   运行时数据     -> 本脚本（目前只有 db.sqlite3）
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
echo "  上传运行时数据到 $SERVER"
echo "========================================"

if [ ! -f financial-dashboard/backend/data/db.sqlite3 ]; then
  echo "本地数据库不存在，跳过"
  exit 0
fi

echo "[1/1] 上传 db.sqlite3..."
rsync -avz financial-dashboard/backend/data/db.sqlite3 \
  $SERVER:$REMOTE_DIR/financial-dashboard/backend/data/db.sqlite3

echo ""
echo "完成。代码更新请在服务器上执行："
echo "  ssh $SERVER"
echo "  $REMOTE_DIR/deploy/server_update.sh"
