#!/bin/bash
# ============================================================
# 一键发布（本地执行）：测试 → 导出干净源码 → rsync 上服务器 → 远端构建重启
#
# 背景：服务器从 GitHub 拉代码受 GFW 干扰（第三方镜像 ghfast.top 已死过一次），
#       改为「本地构建、rsync 推送」模式：git 仍推 GitHub 做版本管理，
#       但部署不再依赖服务器能访问 GitHub。
#
# 用法：./deploy/release.sh
#   服务器前置检查 → 源码 rsync → 视频 rsync → 触发 server_apply.sh
# ============================================================
set -e

SERVER="ubuntu@119.45.220.74"
REMOTE_DIR="/opt/wb_ad"
cd "$(dirname "$0")/.."
ROOT=$(pwd)
COMMIT=$(git rev-parse HEAD)

echo "========================================"
echo "  wb_ad 一键发布  $(date '+%H:%M:%S')"
echo "  目标: $COMMIT"
echo "========================================"

# ---------- 1. 本地测试（不过不上线） ----------
echo "[1/6] 本地测试（typecheck + vitest + pytest）..."
(
  cd financial-dashboard/frontend
  npm run typecheck --silent
  npx vitest run --silent 2>&1 | tail -3
)
(
  cd financial-dashboard/backend
  ./venv/bin/python -m pytest tests/ -q 2>&1 | tail -3
)

# ---------- 2. 导出干净源码（只有 git 跟踪的文件，杜绝本地脏文件上服务器） ----------
echo "[2/6] 导出 HEAD 干净源码..."
EXPORT=$(mktemp -d)
trap 'rm -rf "$EXPORT"' EXIT
git archive HEAD | tar -x -C "$EXPORT"
git ls-files -s HEAD | awk -F'\t' '{split($1,a," "); print a[2], $2}' > "$EXPORT/deploy/manifest.txt"

# ---------- 3. 服务器前置检查（拒绝脏服务器，防止静默覆盖/删除人工改动） ----------
LAST=$(ssh "$SERVER" "cat $REMOTE_DIR/.last-deployed 2>/dev/null" || true)
if [ -z "$LAST" ]; then
  echo "[3/6] 无部署标记（首次运行），跳过前置检查"
elif ! git cat-file -e "$LAST^{commit}" 2>/dev/null; then
  echo "[3/6] 本地没有上次部署的提交 $LAST（历史清洗过？），跳过前置检查"
else
  echo "[3/6] 服务器前置检查..."
  git ls-files -s "$LAST" | awk -F'\t' '{split($1,a," "); print a[2], $2}' > "$EXPORT/deploy/preflight-baseline.txt"
  rsync -a "$ROOT/deploy/rsync-exclude.txt" "$SERVER:$REMOTE_DIR/deploy/rsync-exclude.txt"
  rsync -a "$EXPORT/deploy/preflight-baseline.txt" "$SERVER:$REMOTE_DIR/deploy/preflight-baseline.txt"
  rsync -a "$ROOT/deploy/server_preflight.sh" "$SERVER:$REMOTE_DIR/deploy/server_preflight.sh"
  if ! ssh "$SERVER" "bash $REMOTE_DIR/deploy/server_preflight.sh $REMOTE_DIR $REMOTE_DIR/deploy/preflight-baseline.txt"; then
    echo ""
    echo "✗ 前置检查未通过：服务器上存在基线之外的文件或被修改的源码。"
    echo "  服务器只允许通过发布脚本更新，禁止直接在上面改代码/放文件。"
    echo "  如确认是垃圾文件：ssh 上去清理后重试；"
    echo "  如是需要保留的工作：先备份到本地再清理。"
    exit 1
  fi
fi

# ---------- 4. rsync 源码 + 视频上服务器 ----------
echo "[4/6] rsync 源码与视频..."
rsync -a --delete --exclude-from="$ROOT/deploy/rsync-exclude.txt" \
  "$EXPORT/" "$SERVER:$REMOTE_DIR/"
if [ -d blog/content/videos ] && [ -n "$(ls -A blog/content/videos 2>/dev/null)" ]; then
  rsync -a "$ROOT/blog/content/videos/" "$SERVER:$REMOTE_DIR/blog/content/videos/"
fi

# ---------- 5. 计算变更范围，触发远端构建重启 ----------
echo "[5/6] 触发远端部署..."
FLAGS=""
if [ "$LAST" != "$COMMIT" ]; then
  if [ -n "$LAST" ]; then CHANGED=$(git diff --name-only "$LAST" "$COMMIT"); else CHANGED=$(git ls-files); fi
  echo "$CHANGED" | grep -q "financial-dashboard/frontend" && FLAGS="$FLAGS --build-dash"
  echo "$CHANGED" | grep -q "^blog/" && FLAGS="$FLAGS --build-blog"
  echo "$CHANGED" | grep -q "backend/requirements.txt" && FLAGS="$FLAGS --backend-deps"
fi
ssh "$SERVER" "sudo bash $REMOTE_DIR/deploy/server_apply.sh $COMMIT $FLAGS"

# ---------- 6. 完成 ----------
echo ""
echo "========================================"
echo "  发布完成（$COMMIT）"
echo "========================================"
