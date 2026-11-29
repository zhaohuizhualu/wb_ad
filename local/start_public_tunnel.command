#!/bin/bash
# ============================================================
# wb_ad 公网隧道
#
# 建立反向 SSH 隧道：本机 8080 网关  <->  阿里云服务器 127.0.0.1:18080
# 服务器 Nginx 的 80 端口已指向该隧道，因此公网可直接访问：
#
#     http://118.178.109.55          (仪表盘)
#     http://118.178.109.55/blog     (博客)
#
# 断线会自动重连。关闭窗口即断开。
# ============================================================

KEY="/Users/huizhu1/Desktop/_huizhu_aliyun.pem"
SERVER="root@118.178.109.55"
REMOTE_PORT=18080
LOCAL_PORT=8080

unset HTTP_PROXY HTTPS_PROXY http_proxy https_proxy ALL_PROXY all_proxy

# 清理旧的隧道进程
pkill -f "ssh.*-R 127.0.0.1:${REMOTE_PORT}" 2>/dev/null
sleep 1

echo "========================================="
echo "  启动公网隧道"
echo "  127.0.0.1:${REMOTE_PORT} (服务器) -> ${LOCAL_PORT} (本机)"
echo "========================================="
echo ""
echo "  公网地址: http://118.178.109.55"
echo "  博客:     http://118.178.109.55/blog"
echo ""
echo "  按 Ctrl+C 断开隧道"
echo ""

# 先确认本地网关在跑
if ! curl -s -o /dev/null -m 3 "http://127.0.0.1:${LOCAL_PORT}/"; then
  echo "警告：本地网关 (${LOCAL_PORT}) 未响应，请先启动本地服务。"
  echo ""
fi

while true; do
  ssh -i "$KEY" \
      -o StrictHostKeyChecking=no \
      -o ServerAliveInterval=20 \
      -o ServerAliveCountMax=3 \
      -o ExitOnForwardFailure=yes \
      -o TCPKeepAlive=yes \
      -N -R "127.0.0.1:${REMOTE_PORT}:127.0.0.1:${LOCAL_PORT}" \
      "$SERVER"
  echo "[$(date '+%H:%M:%S')] 隧道断开，5 秒后重连..."
  sleep 5
done
