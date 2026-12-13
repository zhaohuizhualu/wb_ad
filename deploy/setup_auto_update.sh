#!/bin/bash
# ============================================================
# 一次性启用「服务器自动更新」定时任务（在服务器上以 root 执行）
#   sudo bash deploy/setup_auto_update.sh
# 启用后：本地每次 git push，服务器会在 2 分钟内自动 pull+重建+重启。
# 关闭：  sudo systemctl disable --now wb-auto-update.timer
# ============================================================
set -e
APP_DIR=/opt/wb_ad

echo "安装 systemd 定时任务..."
cp "$APP_DIR/deploy/wb-auto-update.service" /etc/systemd/system/
cp "$APP_DIR/deploy/wb-auto-update.timer" /etc/systemd/system/

systemctl daemon-reload
systemctl enable --now wb-auto-update.timer

echo ""
echo "✓ 已启用。当前定时器状态："
systemctl list-timers wb-auto-update.timer --no-pager

echo ""
echo "查看自动更新日志："
echo "  journalctl -u wb-auto-update.service -f"
