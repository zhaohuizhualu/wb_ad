#!/bin/bash
# ============================================================
# 服务器日常更新脚本（ubuntu 用户执行，无需 sudo）
# 用法：ssh 服务器后执行  ./deploy/server_update.sh
# 流程：git pull -> 依赖检查 -> 重建前端 -> 重启服务
# 数据库(db.sqlite3)不入 git，不会被覆盖
# ============================================================
set -e
cd "$(dirname "$0")/.."
APP_DIR=$(pwd)

echo "========================================"
echo "  wb_ad 更新  $(date '+%H:%M:%S')"
echo "========================================"

# ---------- 1. 拉取代码（多源自动降级） ----------
# 直连/单一镜像在国内都是间歇性可用，失败自动换下一个源重试。
echo "[1/4] git pull..."
pull_ok=0
try_pull() {
  # 尝试当前 origin 拉取；成功返回0
  if timeout 60 git pull --ff-only 2>&1; then
    return 0
  fi
  return 1
}

# 依次尝试：当前配置的 origin -> 直连 -> gh-proxy.com -> ghfast.top
MIRRORS=(
  "https://github.com"
  "https://gh-proxy.com/https://github.com"
  "https://ghfast.top/https://github.com"
)
for base in "${MIRRORS[@]}"; do
  git remote set-url origin "${base}/zhaohuizhualu/wb_ad.git"
  echo "  尝试源: ${base}"
  if timeout 90 git pull --ff-only 2>&1; then
    pull_ok=1
    echo "  ✓ 拉取成功（源: ${base}）"
    break
  fi
  echo "  ✗ 该源失败，换下一个..."
done

if [ "$pull_ok" -ne 1 ]; then
  echo "所有源均拉取失败。可稍后重试，或手动执行:"
  echo "  git remote set-url origin https://github.com/zhaohuizhualu/wb_ad.git"
  exit 1
fi

# ---------- 2. 后端依赖（requirements.txt 有变化才重装） ----------
echo "[2/4] 检查后端依赖..."
if git diff HEAD@{1} --name-only 2>/dev/null | grep -q "requirements.txt"; then
  echo "  requirements.txt 有变化，重装依赖..."
  ./venv/bin/pip install --quiet -r financial-dashboard/backend/requirements.txt
else
  echo "  无变化，跳过"
fi

# ---------- 3. 前端（有代码变化才重建） ----------
CHANGED_DASH=$(git diff HEAD@{1} --name-only 2>/dev/null | grep -c "financial-dashboard/frontend" || true)
CHANGED_BLOG=$(git diff HEAD@{1} --name-only 2>/dev/null | grep -c "^blog/" || true)

export NODE_OPTIONS="--max-old-space-size=1536"

if [ "$CHANGED_DASH" -gt 0 ]; then
  echo "[3/4] 重建财务前端（$CHANGED_DASH 个文件变化）..."
  cd $APP_DIR/financial-dashboard/frontend
  npm ci --no-audit --no-fund 2>/dev/null || npm install --no-audit --no-fund
  npm run build
else
  echo "[3/4] 财务前端无变化，跳过"
fi

if [ "$CHANGED_BLOG" -gt 0 ]; then
  echo "      重建博客前端（$CHANGED_BLOG 个文件变化）..."
  cd $APP_DIR/blog/frontend
  npm ci --no-audit --no-fund 2>/dev/null || npm install --no-audit --no-fund
  npm run build
else
  echo "      博客无变化，跳过"
fi

# ---------- 4. 重启服务 ----------
echo "[4/4] 重启服务..."
cd $APP_DIR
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
