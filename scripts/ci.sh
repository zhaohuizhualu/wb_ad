#!/usr/bin/env bash
# 统一质量门禁：一次运行覆盖前后端全部检查，任一步失败即整体失败。
# 门禁项的内容契约由 backend/tests/test_ci_gate.py 锁定。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FE="$ROOT/financial-dashboard/frontend"
BE="$ROOT/financial-dashboard/backend"

step() { printf '\n\033[1m==> %s\033[0m\n' "$1"; }

step "1/5 后端测试（含 API 契约 / schema 等价 / 结构棘轮 / 迁移）"
cd "$BE"
# 优先用 backend venv（本地 financial-dashboard/backend/venv），没有则回退系统 python3
if [ -x "$BE/venv/bin/python" ]; then
  "$BE/venv/bin/python" -m pytest -q -p no:pylama
else
  python3 -m pytest -q -p no:pylama
fi

step "2/5 前端测试（Vitest）"
cd "$FE"
./node_modules/.bin/vitest run

step "3/5 前端类型检查（tsc --noEmit）"
npm run typecheck

step "4/5 前端生产构建（next build）"
npm run build

step "5/5 全部门禁通过"
printf '\033[32m✓ 前后端质量门禁全部通过\033[0m\n'
