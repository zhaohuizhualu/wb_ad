#!/bin/bash
# ============================================================
# 服务器 -> 本地：拉回数据库备份
# 使用场景：服务器上产生了新数据（网站上加的持仓/决策日志），
#           想在本地留一份或恢复到本地开发环境
# ============================================================
set -e

SERVER="ubuntu@119.45.220.74"
REMOTE_DIR="/opt/wb_ad"

cd "$(dirname "$0")/.."

DEST="financial-dashboard/backend/data/db.sqlite3"
BACKUP=""

# 本地已有数据库时先备份
if [ -f "$DEST" ]; then
  BACKUP="${DEST}.$(date +%Y%m%d_%H%M%S).bak"
  cp "$DEST" "$BACKUP"
  echo "本地数据库已备份为 $BACKUP"
fi

echo "拉取服务器数据库..."
rsync -avz $SERVER:$REMOTE_DIR/financial-dashboard/backend/data/db.sqlite3 "$DEST"

echo "完成。"
[ -n "$BACKUP" ] && echo "（如需回滚：mv $BACKUP $DEST）"
