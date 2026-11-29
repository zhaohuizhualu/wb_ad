#!/bin/bash
# ============================================================
# 腾讯云服务器一键部署脚本（在服务器上以 root 执行）
# 用途：部署 financial-dashboard + blog + gateway 全套服务
# 架构：
#   :80   gateway (node)  -> /  :3000 dashboard
#                           -> /blog :3001 blog
#   :8000 FastAPI backend（内部，由 :3000 的 rewrites 代理）
# 守护：systemd 四个服务
# ============================================================
set -e

echo "========================================"
echo "  wb_ad 服务器部署"
echo "========================================"

# ---------- 0. swap（2G 内存机器跑 next build 需要） ----------
if ! swapon --show | grep -q .; then
  echo "[0] 创建 2G swap..."
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
else
  echo "[0] swap 已存在，跳过"
fi

# ---------- 1. 系统依赖 ----------
echo "[1] 安装系统依赖..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq python3 python3-pip python3-venv git curl > /dev/null

# Node.js 20.x
if ! command -v node > /dev/null || ! node -v | grep -q 'v2'; then
  echo "  安装 Node.js 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash - > /dev/null 2>&1
  apt-get install -y -qq nodejs > /dev/null
fi
echo "  node $(node -v), python3 $(python3 --version | cut -d' ' -f2)"

# ---------- 2. 项目目录 ----------
APP_DIR=/opt/wb_ad
mkdir -p $APP_DIR
cd $APP_DIR

# ---------- 3. Python 后端 ----------
echo "[2] 配置 Python 后端..."
if [ ! -d venv ]; then
  python3 -m venv venv
fi
./venv/bin/pip install --quiet --upgrade pip
./venv/bin/pip install --quiet -r financial-dashboard/backend/requirements.txt

# ---------- 4. 前端构建（内存优化参数） ----------
echo "[3] 构建前端（可能需要几分钟）..."
export NODE_OPTIONS="--max-old-space-size=1536"

echo "  [3.1] financial-dashboard frontend..."
cd $APP_DIR/financial-dashboard/frontend
# build 需要完整依赖（typescript/tailwind 等在 devDependencies），不能 --omit=dev
npm ci --no-audit --no-fund 2>/dev/null || npm install --no-audit --no-fund
npm run build

echo "  [3.2] blog frontend..."
cd $APP_DIR/blog/frontend
npm ci --no-audit --no-fund 2>/dev/null || npm install --no-audit --no-fund
npm run build

# ---------- 5. systemd 服务 ----------
echo "[4] 配置 systemd 服务..."

cat > /etc/systemd/system/wb-backend.service << 'EOF'
[Unit]
Description=wb_ad FastAPI backend
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/wb_ad/financial-dashboard/backend
ExecStart=/opt/wb_ad/venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/wb-dashboard.service << 'EOF'
[Unit]
Description=wb_ad financial dashboard (Next.js)
After=network.target wb-backend.service

[Service]
Type=simple
WorkingDirectory=/opt/wb_ad/financial-dashboard/frontend
Environment=NODE_OPTIONS=--max-old-space-size=512
Environment=PORT=3000
ExecStart=/usr/bin/npx next start -p 3000 -H 127.0.0.1
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/wb-blog.service << 'EOF'
[Unit]
Description=wb_ad blog (Next.js)
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/wb_ad/blog/frontend
Environment=NODE_OPTIONS=--max-old-space-size=512
ExecStart=/usr/bin/npx next start -p 3001 -H 127.0.0.1
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/wb-gateway.service << 'EOF'
[Unit]
Description=wb_ad gateway (port 80)
After=network.target wb-dashboard.service wb-blog.service

[Service]
Type=simple
WorkingDirectory=/opt/wb_ad
ExecStart=/usr/bin/node gateway.js 80
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

# gateway 监听 80 需要非特权用户能力，直接 root 跑（简单场景）或改端口
systemctl daemon-reload
systemctl enable wb-backend wb-dashboard wb-blog wb-gateway
systemctl restart wb-backend
sleep 3
systemctl restart wb-dashboard wb-blog
sleep 2
systemctl restart wb-gateway

# ---------- 6. 验证 ----------
echo "[5] 验证服务..."
sleep 5
for url in "http://127.0.0.1:80/" "http://127.0.0.1:80/blog" "http://127.0.0.1:8000/health"; do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$url" || echo "FAIL")
  echo "  $url -> $code"
done

echo ""
echo "========================================"
echo "  部署完成"
echo "========================================"
echo ""
echo "  公网访问: http://$(curl -s --max-time 5 ifconfig.me 2>/dev/null || echo '服务器IP')"
echo "  博客:    上述地址 + /blog"
echo ""
echo "  服务管理:"
echo "    systemctl status wb-backend wb-dashboard wb-blog wb-gateway"
echo "    journalctl -u wb-backend -f    # 看后端日志"
echo ""
