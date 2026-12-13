# wb_ad

个人价值投资工作台 + 技术博客。两个 Next.js 前端 + FastAPI 后端，由统一网关对外提供服务。

- **财务数据平台** `financial-dashboard/` — 公司财务/估值/质量指标、持仓管理、透视盈余、决策日志
- **博客** `blog/` — 内容在 `blog/content/posts/`，图片在 `blog/content/images/`
- **网关** `gateway.js` — `:80` 统一入口：`/` 财务平台，`/blog` 博客

## 部署结构

```
服务器(腾讯云) /opt/wb_ad
├── 代码（git 管理，git pull 更新）
├── venv/ node_modules/ .next/  ← 环境与构建产物（不入库，服务器安装）
└── financial-dashboard/backend/data/db.sqlite3  ← 运行时数据（rsync 同步）
```

## 质量门禁

提交前在本地跑一次统一门禁，覆盖前后端全部检查（后端测试 / 前端测试 / 类型检查 / 生产构建），任一步失败即整体失败：

```bash
./scripts/ci.sh
```

门禁项的内容由 `financial-dashboard/backend/tests/test_ci_gate.py` 锁定，防止漏跑。
结构复杂度棘轮由后端测试自动执行（`tests/test_structure_ratchet.py`）。

## 日常工作流

### 发布代码 / 文章（本地 → 服务器）

**推荐：服务器自动更新（只需配置一次）**

服务器上以 root 启用 systemd 定时器：

```bash
sudo bash /opt/wb_ad/deploy/setup_auto_update.sh
```

之后本地每次 `git push`，服务器会在 2 分钟内自动 pull + 重建变化的前端 + 重启服务。
无新提交时脚本秒退，不会重建或重启。查看日志：`journalctl -u wb-auto-update.service -f`。
关闭自动更新：`sudo systemctl disable --now wb-auto-update.timer`。

**手动更新（未启用自动更新时）**

```bash
# 1. 本地改完代码/文章后
git add -A && git commit -m "..." && git push

# 2. 服务器上（一条命令完成 pull + 重建 + 重启）
ssh ubuntu@119.45.220.74
/opt/wb_ad/deploy/server_update.sh
```

两种方式的更新逻辑相同：`deploy/server_update.sh` 会检查远端是否有新提交，
有变化才重建，无变化直接跳过。手动与定时器共用一把锁，不会并发执行。

### 同步数据

```bash
# 本地数据库 → 服务器（覆盖；先确认服务器没有更新数据）
./deploy/upload.sh

# 服务器数据库 → 本地（自动备份本地旧库）
./deploy/server_pull_data.sh
```

### 首次部署新服务器

```bash
./deploy/upload.sh                          # 传数据
ssh ubuntu@<IP>
sudo mkdir -p /opt/wb_ad && sudo chown ubuntu:ubuntu /opt/wb_ad
cd /opt/wb_ad && git clone <repo-url> .
sudo bash deploy/server_setup.sh            # 装环境+构建+systemd
```

### 本地开发（Mac）

```bash
./local/setup_local.sh                      # 首次
./local/start_local_services.sh             # 启动 localhost:8080
```

## 服务管理（服务器）

```bash
systemctl status wb-backend wb-dashboard wb-blog wb-gateway
journalctl -u wb-backend -f                 # 后端日志
sudo systemctl restart wb-gateway           # 重启单个服务
```
