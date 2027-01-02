#!/bin/bash
# ============================================================
# 服务器前置检查：工作区必须与「上次部署的基线清单」完全一致
# 由本地 deploy/release.sh 在 rsync 之前调用。
#
# 基线 = 上次成功部署的 commit 的文件清单（release.sh 从本地 git 生成）。
# 任何「被修改的源码」「清单外多余文件」「缺失文件」都会中止发布——
# 防止 rsync --delete 静默删除服务器上的未保存工作，
# 也防止服务器上直接改代码导致的构建随机失败。
#
# 服务器只允许通过 release.sh 更新，禁止直接在上面开发。
# 用法: server_preflight.sh <应用目录> <基线清单路径>
# ============================================================
set -e
DIR=${1:-/opt/wb_ad}
MANIFEST=${2:?需要基线清单路径}
cd "$DIR"

FAILED=0
[ -f "$MANIFEST" ] || { echo "  ✗ 基线清单不存在: $MANIFEST"; exit 1; }

# ---------- 1. 基线文件逐一校验内容哈希（symlink 与发布工具自身跳过） ----------
declare -A EXPECTED=()
while read -r sha path; do
  [ -n "$sha" ] || continue
  EXPECTED["$path"]=$sha
  [ -L "$path" ] && continue
  case "$path" in
    deploy/server_preflight.sh|deploy/rsync-exclude.txt|deploy/preflight-baseline.txt)
      # 发布工具由 release.sh 先行同步，无法用旧基线自证，跳过
      continue
      ;;
    deploy/server_update.sh|deploy/server_apply.sh|deploy/setup_auto_update.sh|deploy/wb-auto-update.service|deploy/wb-auto-update.timer)
      # 自动更新/发布脚本：release.sh 已先同步为本地最新版（服务器上的版本由自动更新可能推进过），跳过
      continue
      ;;
    blog/content/posts/*)
      # 网页端编辑的文章由 sync_server_content.sh 回流，不在此校验
      continue
      ;;
  esac
  if [ ! -f "$path" ]; then
    echo "  ✗ 缺失: $path"
    FAILED=1
    continue
  fi
  actual=$(git hash-object "$path" 2>/dev/null || echo MISSING)
  if [ "$actual" != "$sha" ]; then
    echo "  ✗ 被修改: $path"
    FAILED=1
  fi
done < "$MANIFEST"

# ---------- 2. 清单外多余文件检查（运行时目录除外） ----------
while IFS= read -r f; do
  rel=${f#./}
  [ -n "${EXPECTED[$rel]}" ] && continue
  # 自动更新/发布脚本由 release.sh 单独同步（rsync --delete 排除清单保护），不在站点清单里
  case "$rel" in
    deploy/server_update.sh|deploy/server_apply.sh|deploy/setup_auto_update.sh|deploy/wb-auto-update.service|deploy/wb-auto-update.timer) continue ;;
  esac
  echo "  ✗ 多余文件: $rel"; FAILED=1
done < <(
  find . -type d \( \
      -name .git -o -name venv -o -name node_modules -o -name .next -o -name __pycache__ -o -name .pytest_cache \
      -o -path './financial-dashboard/backend/data' \
      -o -path './blog/content/videos' \
      -o -path './blog/frontend/public/videos' \
      -o -path './blog/content/posts' \
    \) -prune -o -type f \
      ! -name '.last-deployed' \
      ! -name 'manifest.txt' \
      ! -name 'preflight-baseline.txt' \
      ! -name 'server_preflight.sh' \
      ! -name 'rsync-exclude.txt' \
      ! -name 'next-env.d.ts' \
      ! -name '.env*' \
      ! -name '*.tsbuildinfo' \
      ! -name '*.log' \
      ! -name '.DS_Store' \
      ! -name '*.sqlite3*' \
      -print
)

if [ "$FAILED" -ne 0 ]; then
  echo "✗ 前置检查未通过"
  exit 1
fi
echo "  ✓ 服务器工作区与上次部署基线一致"
