#!/bin/bash
# ============================================================
# 服务器更新脚本
#   手动执行：./deploy/server_update.sh
#   自动执行：由 wb-auto-update.timer 每 2 分钟触发
# 行为：pull 后对比「当前 HEAD」与「上次成功部署的 commit」标记，
#       一致则秒退（不重建、不重启）；不一致才重建变化的前端并重启。
#       标记法而非 pull 前后对比：代码即使被脚本外的途径拉下来
#       （手动 git pull），下次运行也能发现未部署并补上。
# 数据库(db.sqlite3)不入 git，不会被覆盖。
# ============================================================
set -e
cd "$(dirname "$0")/.."
APP_DIR=$(pwd)
DEPLOYED_MARK="$APP_DIR/.last-deployed"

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
  # --ff-only + 显式 no-rebase：服务器可能配置了 pull.rebase=true，
  # rebase 模式下工作区有本地改动（如 npm install 动过 package-lock.json）
  # 会直接拒绝 pull。ff 模式下未跟踪文件不受影响，已跟踪文件冲突时
  # 报错跳过本源，等下次人工处理，不自动 stash 丢弃服务器侧改动。
  if timeout 90 git -c pull.rebase=false pull --ff-only 2>&1; then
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
LAST_DEPLOYED=$(cat "$DEPLOYED_MARK" 2>/dev/null || true)
if [ "$AFTER" = "$LAST_DEPLOYED" ]; then
  echo "已部署最新（${AFTER:0:7}），无需重建与重启。完成。"
  exit 0
fi
if [ -n "$LAST_DEPLOYED" ]; then
  echo "  待部署：${LAST_DEPLOYED:0:7} -> ${AFTER:0:7}"
  CHANGED_FILES=$(git diff --name-only "$LAST_DEPLOYED" "$AFTER")
else
  echo "  首次运行（无部署标记），全量检查..."
  CHANGED_FILES=$(git ls-files)
fi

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
  # 同步 content/videos 到 frontend/public/videos，确保 Next.js 能服务 AI 资讯视频
  if [ -d "$APP_DIR/blog/content/videos" ]; then
    mkdir -p "$APP_DIR/blog/frontend/public/videos"
    rsync -a --delete "$APP_DIR/blog/content/videos/" "$APP_DIR/blog/frontend/public/videos/"
    echo "        已同步 content/videos -> frontend/public/videos"
  fi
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

# ---------- 部署标记：重启成功后写入，下次无变化则秒退 ----------
echo "$AFTER" > "$DEPLOYED_MARK"
echo ""
echo "完成（已部署 ${AFTER:0:7}）。"
