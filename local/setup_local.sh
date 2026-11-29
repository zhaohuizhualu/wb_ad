#!/bin/bash
# Setup script for local wb_ad development environment
# Run this once before starting services
# Usage: ./setup_local.sh

set -e

PROJECT_DIR="/Users/huizhu1/weibo/wb_ad"
PYTHON_BIN="python3"

echo "========================================="
echo "  wb_ad Local Environment Setup"
echo "========================================="
echo ""

# --- 1. Check prerequisites ---
echo "[1/4] Checking prerequisites..."
echo "  Python: $($PYTHON_BIN --version 2>&1)"
echo "  Node:   $(node --version 2>&1)"
echo "  npm:    $(npm --version 2>&1)"
echo ""

# --- 2. Install Python backend dependencies ---
echo "[2/4] Installing Python backend dependencies..."
cd "$PROJECT_DIR/financial-dashboard/backend"
pip3 install fastapi "uvicorn[standard]" sqlalchemy apscheduler pydantic pydantic-settings python-dateutil loguru httpx requests pytz pandas
echo "  Python dependencies installed."
echo ""

# --- 3. Install Financial Frontend npm dependencies ---
echo "[3/4] Installing Financial Frontend npm dependencies..."
cd "$PROJECT_DIR/financial-dashboard/frontend"
npm install
echo "  Financial frontend dependencies installed."
echo ""

# --- 4. Install Blog Frontend npm dependencies ---
echo "[4/4] Installing Blog Frontend npm dependencies..."
cd "$PROJECT_DIR/blog/frontend"
npm install
echo "  Blog frontend dependencies installed."
echo ""

# --- Check database ---
if [ -f "$PROJECT_DIR/financial-dashboard/backend/data/db.sqlite3" ]; then
    echo "Database found: $PROJECT_DIR/financial-dashboard/backend/data/db.sqlite3"
else
    echo "WARNING: No database file found at $PROJECT_DIR/financial-dashboard/backend/data/db.sqlite3"
    echo "  The backend will create a new empty database on first run."
    echo "  To download the server database, run:"
    echo "    scp -i ~/Desktop/_huizhu_aliyun.pem root@118.178.109.55:/root/wb_env/financial-data/db.sqlite3 $PROJECT_DIR/financial-dashboard/backend/data/db.sqlite3"
fi
echo ""

echo "========================================="
echo "  Setup complete!"
echo "========================================="
echo ""
echo "  Run './start_local_services.sh' to start all services."
echo ""
