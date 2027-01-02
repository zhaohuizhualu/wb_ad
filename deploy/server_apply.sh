#!/bin/bash
# ============================================================
# 服务器应用发布脚本：由本地 deploy/release.sh 触发（源码已 rsync 到位）
# 服务器不再从 GitHub 拉代码（GFW/第三方镜像不稳定），git 仅用于 hash 校验。
#
# 用法: server_apply.sh <commit> [--build-dash] [--build-blog] [--backend-deps] [--refresh]
# 行为: 并发锁 → 依赖安装（按需）→ 前端重建（按需）→ 重启 → 健康检查 → 写标记
#       --refresh：提交未变但服务器代码被重同步（如 git 回退/切分支）时，只重启不重建
# 说明: 标记(.last-deployed)存 commit 哈希；与入参一致且无构建标志时秒退。
# ============================================================
set -e
cd "$(dirname "$0")/.."
APP_DIR=$(pwd)
DEPLOYED_MARK="$APP_DIR/.last-deployed"

COMMIT="${1:-}"
[ -n "$COMMIT" ] || { echo "用法: server_apply.sh <commit> [--build-dash] [--build-blog] [--backend-deps] [--refresh]"; exit 1; }
shift
BUILD_DASH=0; BUILD_BLOG=0; BACKEND_DEPS=0; REFRESH=0
for flag in "$@"; do
  case "$flag" in
    --build-dash)   BUILD_DASH=1 ;;
    --build-blog)   BUILD_BLOG=1 ;;
    --backend-deps) BACKEND_DEPS=1 ;;
    --refresh)      REFRESH=1 ;;
  esac
done

# ---------- 并发保护 ----------
exec 9>/run/wb-update.lock
if ! flock -n 9; then
  echo "已有更新进程在运行，本次跳过 $(date '+%H:%M:%S')"
  exit 0
fi

echo "========================================"
echo "  wb_ad 应用发布  $(date '+%H:%M:%S')"
echo "========================================"

LAST_DEPLOYED=$(cat "$DEPLOYED_MARK" 2>/dev/null || true)
if [ "$COMMIT" = "$LAST_DEPLOYED" ] && [ "$BUILD_DASH$BUILD_BLOG$BACKEND_DEPS" = "000" ]; then
  if [ "$REFRESH" = "1" ]; then
    echo "提交未变（${COMMIT:0:7}），按 --refresh 只重启不重建..."
    cd "$APP_DIR"
    sudo systemctl restart wb-backend wb-dashboard wb-blog wb-gateway
    sleep 5
    for url in "http://127.0.0.1:80/" "http://127.0.0.1:80/blog" "http://127.0.0.1:8000/health"; do
      code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$url" || echo "FAIL")
      echo "  $url -> $code"
    done
    echo "完成（已刷新 ${COMMIT:0:7}）。"
    exit 0
  fi
  echo "已部署最新（${COMMIT:0:7}），无需重建与重启。完成。"
  exit 0
fi

# ---------- 1. 后端依赖 ----------
if [ "$BACKEND_DEPS" = "1" ]; then
  echo "[1/3] 重装后端依赖..."
  ./venv/bin/pip install --quiet -r financial-dashboard/backend/requirements.txt
  echo "  完成"
else
  echo "[1/3] 后端依赖无变化，跳过"
fi

# ---------- 2. 前端重建（有变化才重建） ----------
export NODE_OPTIONS="--max-old-space-size=1536"

if [ "$BUILD_DASH" = "1" ]; then
  echo "[2/3] 重建财务前端..."
  cd "$APP_DIR/financial-dashboard/frontend"
  npm ci --no-audit --no-fund 2>/dev/null || npm install --no-audit --no-fund
  npm run build
else
  echo "[2/3] 财务前端无变化，跳过"
fi

if [ "$BUILD_BLOG" = "1" ]; then
  echo "      重建博客前端..."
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

# ---------- 3. 重启服务 ----------
echo "[3/3] 重启服务..."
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

# ---------- 部署标记：重启成功后写入 ----------
echo "$COMMIT" > "$DEPLOYED_MARK"
echo ""
echo "完成（已部署 ${COMMIT:0:7}）。"
