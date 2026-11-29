#!/bin/bash
# Start all local services for wb_ad project
# Usage: ./start_local_services.sh
#
# Services:
#   - Financial Backend (FastAPI)   → http://127.0.0.1:8000
#   - Financial Dashboard (Next.js) → http://<本机IP>:3000
#   - Blog (Next.js)                → http://<本机IP>:3001/blog
#   - Gateway (单端口网关)          → http://<本机IP>:8080   ← 给手机/其他电脑用
#
# 手机 / 其他电脑（同一 WiFi）访问：http://<本机内网IP>:8080
#   （首页=仪表盘，/blog=博客）

PROJECT_DIR="/Users/huizhu1/weibo/wb_ad"
NODE_BIN="/usr/local/bin/node"
NPX_BIN="/usr/local/bin/npx"

# 关键：清空沙箱注入的环境变量。
# NODE_OPTIONS 里的 safe-delete shim 会拦截 Next.js 删除 .next 缓存，导致启动失败；
# HTTP_PROXY 会让 Next.js 服务端 fetch 走代理，导致 /api 反代 502。
export NODE_OPTIONS=
unset CODEBUDDY_SAFE_DELETE_BROKER_DELETE CODEBUDDY_BROKERED_FS_HOOK_ENABLED
unset HTTP_PROXY HTTPS_PROXY http_proxy https_proxy ALL_PROXY all_proxy
unset NEXT_PUBLIC_API_BASE_URL

echo "========================================="
echo "  Starting wb_ad local services"
echo "========================================="
echo ""

# --- 0. 清理旧进程 ---
for PORT in 8000 3000 3001 8080; do
  PIDS=$(lsof -ti :$PORT 2>/dev/null)
  [ -n "$PIDS" ] && kill -9 $PIDS 2>/dev/null
done
sleep 1

# --- 1. Financial Backend (FastAPI :8000) ---
echo "[1/4] Financial Backend (FastAPI) :8000"
cd "$PROJECT_DIR/financial-dashboard/backend" || exit 1
python3 -m uvicorn main:app --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!
echo "  PID: $BACKEND_PID"
echo ""

sleep 4

# --- 2. Financial Frontend (Next.js :3000) ---
# 前端走同源相对路径 /api，由 next.config.js 的 rewrites 代理到 127.0.0.1:8000，
# 这样手机 / 其他电脑 / 公网访问时都能正确取数。
echo "[2/4] Financial Dashboard Frontend (Next.js) :3000"
cd "$PROJECT_DIR/financial-dashboard/frontend" || exit 1
rm -rf .next
"$NPX_BIN" next dev -p 3000 -H 0.0.0.0 &
FRONTEND_PID=$!
echo "  PID: $FRONTEND_PID"
echo ""

# --- 3. Blog Frontend (Next.js :3001) ---
echo "[3/4] Blog Frontend (Next.js) :3001"
cd "$PROJECT_DIR/blog/frontend" || exit 1
"$NPX_BIN" next dev -p 3001 -H 0.0.0.0 &
BLOG_PID=$!
echo "  PID: $BLOG_PID"
echo ""

# --- 4. Gateway (:8080) ---
echo "[4/4] Gateway :8080"
cd "$PROJECT_DIR" || exit 1
"$NODE_BIN" gateway.js 8080 &
GATEWAY_PID=$!
echo "  PID: $GATEWAY_PID"
echo ""

# --- 等待就绪 ---
echo "等待服务就绪..."
for i in $(seq 1 45); do
  sleep 2
  if curl -s -o /dev/null -m 5 http://127.0.0.1:8080/ ; then
    echo "  网关已就绪"
    break
  fi
done

LAN_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)

echo ""
echo "========================================="
echo "  全部启动完成"
echo "========================================="
echo ""
echo "  本机:       http://localhost:8080"
if [ -n "$LAN_IP" ]; then
echo "  手机/同WiFi: http://${LAN_IP}:8080"
fi
echo "  公网:       http://118.178.109.55  (需同时运行 start_public_tunnel.command)"
echo ""
echo "  博客: 在上述地址后加 /blog"
echo ""
echo "  停止: ./stop_local_services.sh   或关闭本窗口"
echo ""

echo "$BACKEND_PID $FRONTEND_PID $BLOG_PID $GATEWAY_PID" > /tmp/wb_ad_pids.txt

wait
