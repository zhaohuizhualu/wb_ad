#!/bin/bash
# ============================================================
# 服务器更新脚本
#   手动执行：./deploy/server_update.sh
#   自动执行：由 wb-auto-update.timer 每 2 分钟触发
# 行为：pull 后若远端无新提交则秒退（不重建、不重启）；
#       有新提交才重建变化的前端并重启服务。
# 数据库(db.sqlite3)不入 git，不会被覆盖。
# ============================================================
set -e
cd "$(dirname "$0")/.."
APP_DIR=$(pwd)

# 并发保护：手动与定时共用同一把锁，避免重复构建/重启
exec 9>/run/wb-update.lock
if ! flock -n 9; then
  echo "已有更新进程在运行，本次跳过 $(date '+%H:%M:%S')"
  exit 0
fi

echo "========================================"
echo "  wb_ad 更新  $(date '+%H:%M:%S')"
echo "========================================"

# ---------- 1. 拉取代码（优先用上次成功的源，失败自动降级） ----------
echo "[1/4] git pull..."
BEFORE=$(git rev-parse HEAD)
CURRENT=$(git remote get-url origin 2>/dev/null || true)
MIRRORS=()
[ -n "$CURRENT" ] && MIRRORS+=("$CURRENT")
MIRRORS+=(
  "https://github.com/zhaohuizhualu/wb_ad.git"
  "https://gh-proxy.com/https://github.com/zhaohuizhualu/wb_ad.git"
  "https://ghfast.top/https://github.com/zhaohuizhualu/wb_ad.git"
)
pull_ok=0
for url in "${MIRRORS[@]}"; do
  git remote set-url origin "$url"
  echo "  尝试源: $url"
  if timeout 90 git pull --ff-only 2>&1; then
    pull_ok=1
    echo "  ✓ 拉取成功"
    break
  fi
  echo "  ✗ 失败，换下一个源..."
done

if [ "$pull_ok" -ne 1 ]; then
  echo "所有源均拉取失败，稍后自动重试。"
  exit 1
fi

AFTER=$(git rev-parse HEAD)
if [ "$BEFORE" = "$AFTER" ]; then
  echo "已是最新（${BEFORE:0:7}），无需重建与重启。完成。"
  exit 0
fi
echo "  更新到 ${AFTER:0:7}"

# 本次 pull 引入的变更文件（用于按变化范围重建）
CHANGED_FILES=$(git diff --name-only "$BEFORE" "$AFTER")

# ---------- 2. 后端依赖 ----------
echo "[2/4] 检查后端依赖..."
if echo "$CHANGED_FILES" | grep -q "requirements.txt"; then
  ./venv/bin/pip install --quiet -r financial-dashboard/backend/requirements.txt
  echo "  requirements.txt 有变化，已重装"
else
  echo "  无变化，跳过"
fi

# ---------- 3. 前端（有变化才重建） ----------
CHANGED_DASH=$(echo "$CHANGED_FILES" | grep -c "financial-dashboard/frontend" || true)
CHANGED_BLOG=$(echo "$CHANGED_FILES" | grep -c "^blog/" || true)
export NODE_OPTIONS="--max-old-space-size=1536"

if [ "$CHANGED_DASH" -gt 0 ]; then
  echo "[3/4] 重建财务前端（$CHANGED_DASH 个文件）..."
  cd "$APP_DIR/financial-dashboard/frontend"
  npm ci --no-audit --no-fund 2>/dev/null || npm install --no-audit --no-fund
  npm run build
else
  echo "[3/4] 财务前端无变化，跳过"
fi

if [ "$CHANGED_BLOG" -gt 0 ]; then
  echo "      重建博客前端（$CHANGED_BLOG 个文件）..."
  cd "$APP_DIR/blog/frontend"
  npm ci --no-audit --no-fund 2>/dev/null || npm install --no-audit --no-fund
  npm run build
else
  echo "      博客无变化，跳过"
fi

# ---------- 4. 重启服务 ----------
echo "[4/4] 重启服务..."
cd "$APP_DIR"
sudo systemctl restart wb-backend wb-dashboard wb-blog wb-gateway
sleep 5

# ---------- 验证 ----------
echo ""
echo "健康检查："
for url in "http://127.0.0.1:80/" "http://127.0.0.1:80/blog" "http://127.0.0.1:8000/health"; do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$url" || echo "FAIL")
  echo "  $url -> $code"
done
echo ""
echo "完成。"
