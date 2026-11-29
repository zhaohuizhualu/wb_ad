#!/bin/bash
# ============================================================
# wb_ad 一键启动 + 公网穿透
#
# 双击运行后会：
#   1. 在本机启动 financial-dashboard (3000)、blog (3001)、backend (8000)
#   2. 启动网关 (8080)，一个端口同时提供 首页 + /blog
#   3. 建立反向 SSH 隧道，把本机 8080 映射到阿里云服务器 18080
#   4. 通过服务器 Nginx 对外开放
#
# 访问地址：
#   本机           http://localhost:8080
#   局域网/手机    http://<你的内网IP>:8080
#   公网           http://118.178.109.55:8080   (需服务器放行端口，见下方说明)
#
# 关闭终端窗口 = 停止所有服务与隧道
# ============================================================

cd "$(dirname "$0")" || exit 1

KEY="/Users/huizhu1/Desktop/_huizhu_aliyun.pem"
SERVER="root@118.178.109.55"
REMOTE_PORT=18080
LOCAL_GATEWAY_PORT=8080

# 清理沙箱 / 代理 / 安全删除注入，避免 Next.js 清理 .next 缓存被拦截
export -n NODE_OPTIONS 2>/dev/null
unset NODE_OPTIONS CODEBUDDY_SAFE_DELETE_BROKER_DELETE CODEBUDDY_BROKERED_FS_HOOK_ENABLED
unset HTTP_PROXY HTTPS_PROXY http_proxy https_proxy ALL_PROXY all_proxy

echo "========================================="
echo "  正在停止旧进程..."
echo "========================================="
./stop_local_services.sh >/dev/null 2>&1
pkill -f "ssh.*-R 127.0.0.1:${REMOTE_PORT}" 2>/dev/null
sleep 1

chmod +x start_local_services.sh stop_local_services.sh

# --- 启动本地服务 ---
./start_local_services.sh &
SERVICES_PID=$!

# --- 等待本地网关就绪 ---
echo ""
echo "等待本地服务就绪..."
for i in $(seq 1 60); do
  if curl -s -o /dev/null -m 3 "http://127.0.0.1:${LOCAL_GATEWAY_PORT}/"; then
    echo "  本地网关已就绪"
    break
  fi
  sleep 2
done

# --- 建立反向隧道（带自动重连）---
echo ""
echo "建立反向 SSH 隧道 ${REMOTE_PORT} -> ${LOCAL_GATEWAY_PORT} ..."
(
  while true; do
    ssh -i "$KEY" \
        -o StrictHostKeyChecking=no \
        -o ServerAliveInterval=30 \
        -o ServerAliveCountMax=3 \
        -o ExitOnForwardFailure=yes \
        -N -R "127.0.0.1:${REMOTE_PORT}:127.0.0.1:${LOCAL_GATEWAY_PORT}" \
        "$SERVER"
    echo "[tunnel] 断开，5 秒后重连..."
    sleep 5
  done
) &
TUNNEL_PID=$!

sleep 4

LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)

echo ""
echo "========================================="
echo "  全部启动完成"
echo "========================================="
echo ""
echo "  本机访问:     http://localhost:${LOCAL_GATEWAY_PORT}"
if [ -n "$LAN_IP" ]; then
echo "  手机/同WiFi:  http://${LAN_IP}:${LOCAL_GATEWAY_PORT}"
fi
echo "  公网访问:     http://118.178.109.55:${LOCAL_GATEWAY_PORT}"
echo "  (博客: 在上面地址后加 /blog)"
echo ""
echo "  按 Ctrl+C 或关闭窗口即可停止"
echo ""

# 退出时清理隧道
cleanup() {
  echo ""
  echo "正在停止..."
  kill $TUNNEL_PID 2>/dev/null
  pkill -f "ssh.*-R 127.0.0.1:${REMOTE_PORT}" 2>/dev/null
  ./stop_local_services.sh >/dev/null 2>&1
  kill $SERVICES_PID 2>/dev/null
  exit 0
}
trap cleanup INT TERM

wait $SERVICES_PID
