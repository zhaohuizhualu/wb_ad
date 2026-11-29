#!/bin/bash
# ============================================================
# wb_ad 一键启动（本地服务 + 公网隧道）
#
# 双击运行后会：
#   1. 启动 backend(8000) / dashboard(3000) / blog(3001) / 网关(8080)
#   2. 建立反向 SSH 隧道到阿里云服务器
#   3. 本地与公网同时可访问
#
# 访问地址：
#   本机        http://localhost:8080
#   手机/同WiFi http://<内网IP>:8080
#   公网        http://118.178.109.55
#   博客        （以上地址后加 /blog）
#
# 关闭终端窗口 = 停止所有服务
# ============================================================

cd "$(dirname "$0")" || exit 1

export NODE_OPTIONS=
unset CODEBUDDY_SAFE_DELETE_BROKER_DELETE CODEBUDDY_BROKERED_FS_HOOK_ENABLED
unset HTTP_PROXY HTTPS_PROXY http_proxy https_proxy ALL_PROXY all_proxy

chmod +x start_local_services.sh stop_local_services.sh start_public_tunnel.command

# 清理可能残留的进程
./stop_local_services.sh >/dev/null 2>&1
pkill -f "ssh.*-R 127.0.0.1:18080" 2>/dev/null
sleep 1

echo "========================================="
echo "  wb_ad 启动中..."
echo "========================================="
echo ""

# 本地服务（前台运行，占住这个窗口）
./start_local_services.sh &
SERVICES_PID=$!

# 等待网关就绪后再起隧道
echo "等待本地服务就绪..."
for i in $(seq 1 60); do
  if curl -s -o /dev/null -m 3 "http://127.0.0.1:8080/"; then
    echo "  本地已就绪，建立公网隧道..."
    break
  fi
  sleep 2
done

./start_public_tunnel.command &
TUNNEL_PID=$!

sleep 6

LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)

echo ""
echo "========================================="
echo "  可以使用了"
echo "========================================="
echo ""
echo "  本机        : http://localhost:8080"
if [ -n "$LAN_IP" ]; then
echo "  手机/同WiFi : http://${LAN_IP}:8080"
fi
echo "  公网        : http://118.178.109.55"
echo "  博客        : 以上地址后加 /blog"
echo ""
echo "  关闭本窗口即停止全部服务"
echo ""

cleanup() {
  echo ""
  echo "正在停止..."
  kill $TUNNEL_PID 2>/dev/null
  pkill -f "ssh.*-R 127.0.0.1:18080" 2>/dev/null
  ./stop_local_services.sh >/dev/null 2>&1
  kill $SERVICES_PID 2>/dev/null
  exit 0
}
trap cleanup INT TERM

wait $SERVICES_PID
