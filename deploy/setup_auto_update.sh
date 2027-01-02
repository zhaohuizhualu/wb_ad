#!/bin/bash
# ============================================================
# 启用 / 刷新「服务器自动更新」定时任务（在服务器上以 root 执行）
#   sudo bash deploy/setup_auto_update.sh
# 行为：安装 wb-auto-update.service/.timer → daemon-reload → enable --now
#       → 清理失效的临时定时器 wb-auto-update-0730.*（引用已删除的旧脚本）
# 说明（2027-01-02 恢复）：
#   - 每 2 分钟拉取 GitHub，只做 ff-only；按变更范围重建/重启（复用 server_apply.sh）
#   - 发布仍以 Mac 的 ./deploy/release.sh 为正式通道；自动更新作为兜底，
#     两者共用 /run/wb-update.lock 互斥，git 对齐见 deploy/server_update.sh 头注释
# 关闭：  sudo systemctl disable --now wb-auto-update.timer
# 查看：  journalctl -u wb-auto-update.service -n 50 --no-pager
#         cat /opt/wb_ad/.git/wb-auto-update/last-error
# ============================================================
set -e
APP_DIR=/opt/wb_ad

echo "安装 systemd 定时任务..."
install -m 644 "$APP_DIR/deploy/wb-auto-update.service" /etc/systemd/system/wb-auto-update.service
install -m 644 "$APP_DIR/deploy/wb-auto-update.timer" /etc/systemd/system/wb-auto-update.timer

# 清理 2026-12-21 遗留的临时定时器（指向已删除的 server_update.sh 旧路径，每天 07:30 失败一次）
for unit in wb-auto-update-0730.timer wb-auto-update-0730.service; do
  if systemctl is-active --quiet "$unit" 2>/dev/null || [ -f "/run/systemd/transient/$unit" ]; then
    systemctl stop "$unit" 2>/dev/null || true
    echo "  已停止临时定时器 $unit"
  fi
done

# Node 版本决定自动更新的生效范围：
#   - Node >= 22：前端可构建，全部生效文件（前端/博客/后端/gateway）的提交都会自动上线
#   - Node < 22 ：前端无法构建；设 WB_UPDATE_DYNAMIC_ONLY=1，只自动上线后端 python/json 与 gateway.js
#                 的提交（server_apply 只重启服务，不构建前端），前端/依赖类提交留给 release.sh
DROPIN_DIR=/etc/systemd/system/wb-auto-update.service.d
mkdir -p "$DROPIN_DIR"
NODE_VER=$(node -v 2>/dev/null || true)
NODE_MAJOR=$(printf '%s' "$NODE_VER" | sed -n 's/^v\([0-9]*\)\..*/\1/p')
if [ -n "$NODE_MAJOR" ] && [ "$NODE_MAJOR" -ge 22 ]; then
  rm -f "$DROPIN_DIR/10-dynamic-only.conf"
  echo "  Node ${NODE_VER} ≥ 22：自动更新范围 = 全部生效文件"
else
  printf '[Service]\nEnvironment=WB_UPDATE_DYNAMIC_ONLY=1\n' > "$DROPIN_DIR/10-dynamic-only.conf"
  echo "  ⚠ Node ${NODE_VER:-未安装} < 22：自动更新仅覆盖后端/网关（gateway.js）提交；前端/依赖类仍需 Mac ./deploy/release.sh"
fi

systemctl daemon-reload
systemctl enable --now wb-auto-update.timer
systemctl restart wb-auto-update.timer

echo ""
echo "✓ 已启用。当前定时器状态："
systemctl list-timers 'wb-auto-update*' --all --no-pager || true

echo ""
echo "查看自动更新日志："
echo "  journalctl -u wb-auto-update.service -f"
