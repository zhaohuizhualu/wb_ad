#!/bin/bash
# ============================================================
# 服务器自动更新脚本（2027-01-02 恢复，替代 0312f74 删除的旧版）
#   手动执行：bash deploy/server_update.sh
#   自动执行：wb-auto-update.timer 每 2 分钟触发（root）
#
# 设计（与旧版的差别）：
#   - 只做 git 拉取 + 变更判定；依赖/构建/重启/健康检查/写标记全部复用
#     deploy/server_apply.sh，与 Mac 上 release.sh 走同一条执行路径。
#   - 拉取源：直连 GitHub → gh-proxy.com → hk.gh-proxy.com（上次成功的源优先）；
#     全部失败只记一行日志、正常退出，下一轮自动重试（GFW 抖动不刷 failed）。
#   - 线上版本以 .last-deployed 为准（release.sh 经 rsync 发布，.git 的 HEAD 可能落后）：
#       TARGET == MARK 且 HEAD 落后 → 仅对齐引用，不重建不重启
#       MARK 是 TARGET 祖先            → ff-only 快进后按变更范围部署
#       TARGET 是 MARK 祖先            → release.sh 已 rsync 但未推送，不回退，等推送
#       其他                            → 分叉，fail 待人工
#   - 变更判定只看「生效文件」，并区分「是否需要 Node 构建」：
#       后端 python/json、gateway.js     → 只重启（server_apply 无构建标志），Node v20 也能上线
#       requirements.txt                 → pip（Node 无关）
#       财务前端 / 博客前端源码           → 需 Node >= 22 构建；Node 不足时拒绝构建、不重启线上、写 last-error
#       文档/测试/部署脚本/CLAUDE.md 等   → 只对齐 HEAD，不重建不重启
#   - WB_UPDATE_DYNAMIC_ONLY=1（Node < 22 的服务器由 setup_auto_update.sh 写 drop-in）：
#       只自动上线后端/网关变更；前端/依赖类提交跳过构建（对齐 HEAD、留给 release.sh）
#   - 失败一律 exit 1 并写 .git/wb-auto-update/last-error（journalctl 可查，不刷屏）。
# 数据库(db.sqlite3)不入 git，不会被覆盖。
# ============================================================
set -e
cd "$(dirname "$0")/.."
APP_DIR=$(pwd)
MARK_FILE="$APP_DIR/.last-deployed"
# 服务器本地状态：last-seen=最后处理过的 GitHub 提交（文档类提交也推进它，避免每轮重复检测）、
# last-mirror=上次成功的拉取源、last-error=最近一次失败原因
STATE_DIR="$APP_DIR/.git/wb-auto-update"
LAST_SEEN_FILE="$STATE_DIR/last-seen"
REMOTE_MAIN_REF="refs/remotes/origin/main"
MIN_NODE_MAJOR=22
# 可选：仅动态更新后端（financial-dashboard/backend 的 python/json）+ 网关（gateway.js）：
#   WB_UPDATE_DYNAMIC_ONLY=1 时，前端/博客/依赖类提交不触发构建（只对齐 HEAD，留给 release.sh），
#   后端码与 gateway.js 的变更仍自动上线（server_apply 重启服务即可，不需要 Node 22）。
# Node < 22 的服务器由 setup_auto_update.sh 据此写 drop-in，升级 Node >=22 后自动移除。
DYNAMIC_ONLY="${WB_UPDATE_DYNAMIC_ONLY:-0}"
DEFAULT_MIRRORS=(
  "https://github.com/zhaohuizhualu/wb_ad.git"
  "https://gh-proxy.com/https://github.com/zhaohuizhualu/wb_ad.git"
  "https://hk.gh-proxy.com/https://github.com/zhaohuizhualu/wb_ad.git"
)

# git safe.directory（timer 以 root 运行、仓库属主是 ubuntu）
export GIT_CONFIG_COUNT=1
export GIT_CONFIG_KEY_0=safe.directory
export GIT_CONFIG_VALUE_0="$APP_DIR"

mkdir -p "$STATE_DIR"

fail() {
  printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1" > "$STATE_DIR/last-error"
  echo "✗ $1" >&2
  exit 1
}

# 尝试一个源：ls-remote 探活 + fetch main 到 refs/remotes/origin/main
try_fetch() {
  local url=$1
  echo "  尝试源: $url"
  GIT_TERMINAL_PROMPT=0 timeout 90 git ls-remote "$url" refs/heads/main 2>/dev/null | grep -q . || return 1
  timeout 120 git fetch --force --quiet "$url" "+refs/heads/main:$REMOTE_MAIN_REF" 2>&1 || return 1
  echo "$url" > "$STATE_DIR/last-mirror"
  return 0
}

# 拉取（上次成功的源优先，其余按默认顺序）
fetch_all() {
  local mirrors=("${DEFAULT_MIRRORS[@]}")
  if [ -s "$STATE_DIR/last-mirror" ]; then
    local last; last=$(cat "$STATE_DIR/last-mirror")
    mirrors=("$last" $(printf '%s\n' "${DEFAULT_MIRRORS[@]}" | grep -vxF "$last" || true))
  fi
  for url in "${mirrors[@]}"; do
    if try_fetch "$url"; then
      echo "  ✓ 拉取成功"
      return 0
    fi
    echo "  ✗ 失败，换下一个源..."
  done
  return 1
}

# ---------- 0. 并发保护：手动/定时/release.sh 共用一把锁 ----------
# 需要 flock（Linux util-linux）；无 flock 时直接失败而不是静默“跳过”
command -v flock >/dev/null || { echo "✗ 缺少 flock，无法加锁" >&2; exit 1; }
exec 9>"${WB_UPDATE_LOCK:-/run/wb-update.lock}"
if ! flock -n 9; then
  echo "已有更新进程在运行，本次跳过 $(date '+%H:%M:%S')"
  exit 0
fi

# ---------- 1. 拉取代码（只 fetch；不 merge/rebase，不做本地修改） ----------
echo "========================================"
echo "  wb_ad 自动更新  $(date '+%Y-%m-%d %H:%M:%S')"
echo "========================================"
echo "[1/4] git fetch..."
if ! fetch_all; then
  echo "所有源均拉取失败，稍后自动重试。"
  printf '%s fetch failed\n' "$(date '+%Y-%m-%d %H:%M:%S')" >> "$STATE_DIR/fetch-failures.log"
  exit 0
fi

TARGET=$(git rev-parse "$REMOTE_MAIN_REF")
HEAD=$(git rev-parse HEAD)

# ---------- 2. 快进 / 对齐（不自动回退、不覆盖） ----------
MARK=$(cat "$MARK_FILE" 2>/dev/null || true)
if [ -z "$MARK" ]; then
  # 无部署标记（全新环境）：以当前 HEAD 为基线
  MARK=$HEAD
  echo "  无 .last-deployed 标记，基线取 HEAD（${MARK:0:7}）"
fi
if ! git cat-file -e "$MARK^{commit}" 2>/dev/null; then
  # 线上版本是 Mac release.sh rsync 的提交、服务器 git 从没拉过它：
  # 先拉全部分支/标签补齐对象（ls-remote 只探活，这里不带 refspec 拉全量 ref）
  echo "  服务器 git 缺少线上版本提交 ${MARK:0:7}，尝试拉全量 ref 补齐对象..."
  for url in "${DEFAULT_MIRRORS[@]}"; do
    if timeout 150 git fetch --force --quiet "$url" "+refs/heads/*:refs/remotes/origin/*" "+refs/tags/*:refs/tags/*" 2>/dev/null; then :; fi
    git cat-file -e "$MARK^{commit}" 2>/dev/null && break
  done
  git cat-file -e "$MARK^{commit}" 2>/dev/null || \
    fail "服务器 git 缺少部署标记提交 ${MARK:0:7}，无法校验线上基线（请在服务器 git fetch 或核对 .last-deployed）"
fi

if [ "$TARGET" = "$MARK" ]; then
  if [ "$HEAD" != "$TARGET" ]; then
    echo "[2/4] 线上已是 GitHub 最新（${MARK:0:7}），仅对齐服务器 HEAD：${HEAD:0:7} -> ${TARGET:0:7}"
    git update-ref refs/backup/before-sync "$HEAD" 2>/dev/null || true
    git reset -q --hard "$TARGET"
  fi
  echo "$TARGET" > "$LAST_SEEN_FILE"
  rm -f "$STATE_DIR/last-error"
  echo "无新提交（${TARGET:0:7}）。完成。"
  exit 0
fi

if git merge-base --is-ancestor "$MARK" "$TARGET"; then
  # 正常快进：线上版本是远端的祖先
  echo "[2/4] 快进：${MARK:0:7} -> ${TARGET:0:7}"
  if [ "$HEAD" = "$TARGET" ]; then
    # HEAD 已是目标（此前手动拉过 / 上次已对齐）：MARK != TARGET 说明线上版本还没跟上目标，
    # 仍按变更范围走 server_apply（MARK 是 TARGET 祖先，差异就是 MARK..TARGET）
    : # HEAD 已是目标（此前手动拉过），只补部署
  elif [ "$HEAD" = "$MARK" ]; then
    # 线上工作区 = MARK 的提交内容（release.sh 发布后或被自动更新对齐过）。
    # 要求工作区相对 HEAD 与相对 MARK 都无已跟踪改动：
    #   - 相对 HEAD（=MARK）有改动 → 有人手工改了代码，不覆盖
    #   - 与 MARK 不一致 → 工作区不是线上版本的内容，不覆盖
    # 注意比对用 git diff <tree>，不用 diff-index --quiet（后者会被 index stat 缓存误判为脏）
    if [ -n "$(git diff --name-only HEAD -- 2>/dev/null)" ] || [ -n "$(git diff --name-only "$MARK" -- 2>/dev/null)" ]; then
      fail "服务器有未提交的已跟踪文件改动，拒绝自动快进（请人工处理）"
    fi
    git merge --ff-only --quiet "$TARGET"
  else
    # HEAD 停在别的旧提交（都是 TARGET 祖先）。工作区内容应与 HEAD（自动对齐过的文档提交）或
    # MARK（release.sh rsync 的内容）之一完全一致且无未提交改动；两者都不是 → 有人工改动，拒绝
    d_head=$(git diff --name-only HEAD -- 2>/dev/null || true)
    d_mark=$(git diff --name-only "$MARK" -- 2>/dev/null || true)
    if [ -n "$d_head" ] && [ -n "$d_mark" ]; then
      fail "服务器工作区既不等于 HEAD 也不等于线上版本（${MARK:0:7}），疑似有人工改动，拒绝自动对齐"
    fi
    git reset -q --hard "$TARGET"
  fi
elif git merge-base --is-ancestor "$TARGET" "$MARK"; then
  # release.sh 直接 rsync 的提交还没推到 GitHub：不回退，等推送后自然对齐
  echo "  服务器线上版本（${MARK:0:7}）领先 GitHub（${TARGET:0:7}），不拉取，等待推送后对齐。"
  exit 0
else
  fail "服务器线上版本（${MARK:0:7}）与 GitHub（${TARGET:0:7}）已分叉，需人工处理"
fi
AFTER=$(git rev-parse HEAD)

# ---------- 3. 变更判定：只关心实际生效的文件 ----------
# 生效：财务前端/博客前端源码与静态资源、后端 python/json、requirements.txt、gateway.js
# 不生效：docs/、CLAUDE.md、README、*/tests/、deploy/、.githooks/、文章 markdown 等
# 返回 0=生效，1=不生效（每个分支都显式 return）
is_effective() {
  local f=$1
  case "$f" in
    deploy/*|docs/*|.githooks/*|.gitignore|CLAUDE.md|README.md|.DS_Store) return 1 ;;
    */tests/*|*/test/*|*/__pycache__/*) return 1 ;;
  esac
  case "$f" in
    gateway.js) return 0 ;;
    financial-dashboard/frontend/*|blog/frontend/*) return 0 ;;
    financial-dashboard/backend/*)
      case "$f" in
        *__init__.py) return 1 ;;  # 空包标记不影响运行
        *.py|*.json|*.toml|*.cfg|*.ini) return 0 ;;
      esac
      case "$f" in
        financial-dashboard/backend/requirements*.txt) return 0 ;;  # pip 依赖清单
      esac
      return 1 ;;
  esac
  return 1
}

# 标志含义（去掉 Node 预检后）：
#   NEED_BACK = 后端 python/json 或 gateway.js 有变更 → 只重启（不重建前端）
#   NEED_FE   = 财务前端 / 博客前端源码有变更 → 需要 Node 构建
#   NEED_REQ  = requirements.txt 有变更 → 需要 pip（Node 无关）
NEED_BACK=0; NEED_FE=0; NEED_REQ=0
# 变更基线：以「上次成功部署的版本」MARK（.last-deployed）为准，保证 MARK..AFTER 之间的差异都被处理。
# 不用 last-seen：它在「跳过构建 / 对齐」等轮次也会推进，不能代表线上已部署的内容。
# MARK == AFTER 只可能出现在 HEAD==TARGET 且线上标记已等于目标（无差异，下面会自然得到 0 个生效文件）。
if [ -n "$MARK" ] && git cat-file -e "$MARK^{commit}" 2>/dev/null && [ "$MARK" != "$AFTER" ]; then
  CHANGED=$(git diff --name-only "$MARK" "$AFTER")
else
  CHANGED=""
fi

while IFS= read -r f; do
  if [ -z "$f" ]; then
    continue
  fi
  if is_effective "$f"; then
    case "$f" in
      financial-dashboard/frontend/*|blog/frontend/*) NEED_FE=1 ;;
      financial-dashboard/backend/requirements.txt) NEED_REQ=1 ;;
      *) NEED_BACK=1 ;;  # 后端 python/json、gateway.js：不需要 Node，重启服务即可生效
    esac
  fi
done <<< "$CHANGED"

if [ "$NEED_BACK" = 0 ] && [ "$NEED_FE" = 0 ] && [ "$NEED_REQ" = 0 ]; then
  # 纯文档/测试/部署脚本变更：线上无变化，不重建、不重启，.last-deployed 保持不变
  echo "$AFTER" > "$LAST_SEEN_FILE"
  rm -f "$STATE_DIR/last-error"
  echo "  只涉及非生效文件（文档/测试/部署脚本），无需重建与重启。已对齐到 ${AFTER:0:7}。"
  exit 0
fi

if [ "$DYNAMIC_ONLY" = "1" ] && [ "$NEED_BACK" = 0 ]; then
  # 仅前端/依赖类变更，而本服务器处于「后端动态更新」模式（Node < 22）：
  # 不构建、不重启，HEAD 已对齐；构建上线交给 Mac ./deploy/release.sh（它写 .last-deployed 后自然对齐）
  echo "$AFTER" > "$LAST_SEEN_FILE"
  rm -f "$STATE_DIR/last-error"
  echo "  仅前端/依赖类变更（需 Node >= v${MIN_NODE_MAJOR} 构建），服务器为后端动态更新模式，跳过构建；"
  echo "  已对齐到 ${AFTER:0:7}，前端发布请在 Mac 执行 ./deploy/release.sh。"
  exit 0
fi

# ---------- 4. 环境预检：只有需要前端构建（NEED_FE=1）才检查 Node ----------
# 后端/python/gateway.js 的变更不需要 Node 构建（server_apply 只重启服务），v20 也能自动上线；
# 前端要求 Node >= 22，不足时拒绝构建、不重启线上：HEAD 已对齐到 TARGET 但线上仍是旧构建，
# .last-deployed 保持旧值、last-seen 不前进 → 之后每轮都停在「构建被拒」并写 last-error；
# 直到 Mac 执行 ./deploy/release.sh 发布（写新 .last-deployed、HEAD 已是 TARGET 时 server_apply 标为已部署）
# 或服务器升级 Node 22 后自然恢复。此期间站点运行旧版本不受影响。
if [ "$NEED_FE" = 1 ]; then
  NODE_VER=$(node -v 2>/dev/null || true)
  NODE_MAJOR=$(printf '%s' "$NODE_VER" | sed -n 's/^v\([0-9]*\)\..*/\1/p')
  if [ -z "$NODE_MAJOR" ] || [ "$NODE_MAJOR" -lt "$MIN_NODE_MAJOR" ]; then
    fail "服务器 Node 版本 ${NODE_VER:-未安装} 低于前端要求（>=v${MIN_NODE_MAJOR}），无法构建前端；本次未重建、未重启线上。请在 Mac 执行 ./deploy/release.sh 发布，或在服务器升级 Node"
  fi
fi

# ---------- 5. 交给 server_apply.sh：依赖/构建/重启/健康检查/写 .last-deployed ----------
echo "[3/4] 调用 server_apply.sh (fe=$NEED_FE back=$NEED_BACK req=$NEED_REQ)..."
FLAGS=""
[ "$NEED_FE" = 1 ] && FLAGS="$FLAGS --build-dash --build-blog"
[ "$NEED_REQ" = 1 ] && FLAGS="$FLAGS --backend-deps"
if ! bash "$APP_DIR/deploy/server_apply.sh" "$AFTER" $FLAGS; then
  fail "server_apply.sh 执行失败（${AFTER:0:7}），详见 journalctl -u wb-auto-update.service"
fi
echo "$AFTER" > "$LAST_SEEN_FILE"
rm -f "$STATE_DIR/last-error"
echo "[4/4] 完成（已部署 ${AFTER:0:7}，标记 $MARK_FILE）。"
