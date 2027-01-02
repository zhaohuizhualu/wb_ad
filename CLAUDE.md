# wb_ad 仓库规范

## 开发模型（多入口 Agent，详见 docs/adr/0028）

- 任意入口（Mac Claude / Mac workbuddy / 手机 workbuddy）开发 → push GitHub。
- **上线只有一条路**：在 Mac 主开发机上 `git pull && ./deploy/release.sh`。
- 网页端编辑（写博客、改持仓）会在每次发布前自动回流 git（`sync_server_content.sh`），
  不要手动去服务器收拾文章文件。

## 部署与发布

**两条上线通道（2027-01-02 起，恢复服务器自动拉取）**：

1. **显式发布（主通道）**：Mac 主开发机 `git pull && ./deploy/release.sh`。
2. **服务器自动更新（恢复，兜底/抢先）**：`wb-auto-update.timer` 每 2 分钟跑
   `deploy/server_update.sh`：拉 GitHub（直连 → gh-proxy.com → hk.gh-proxy.com 兜底）→
   只对**生效文件**变更调用 `server_apply.sh` 构建重启；纯文档/测试/脚本提交只对齐 HEAD。

```bash
./deploy/release.sh             # 一键发布：回收网页编辑→测试→rsync→远端构建重启→健康检查
./deploy/sync_server_content.sh # 仅回收服务器网页端编辑（文章+数据库）
./deploy/upload.sh              # 仅同步运行时数据（db.sqlite3）与视频，不发布代码
ssh ubuntu@119.45.220.74 'sudo bash /opt/wb_ad/deploy/setup_auto_update.sh'  # 安装/重装定时器
```

- `deploy/server_preflight.sh`：发布前校验服务器工作区与清单一致，
  **清单外的文件/被改动的源码会中止发布**——防止 rsync --delete 静默删掉服务器上的工作。
  自动更新脚本（server_update/server_apply/setup_auto_update/*.service/*.timer）由
  release.sh 先行同步并被排除清单保护，不参与基线校验。
- `deploy/server_apply.sh`：服务器侧应用脚本（依赖/构建/重启/健康检查/标记）。
  入参 commit 与 `.last-deployed` 一致且无构建标志时秒退（`--refresh` 只重启不重建）。
- `deploy/server_update.sh`：自动更新入口（只 fetch + 变更判定 + 调 server_apply）。
  状态在 `/opt/wb_ad/.git/wb-auto-update/`（last-seen / last-mirror / last-error / fetch-failures.log）。
  - 线上版本以 `.last-deployed` 为准（release.sh rsync 后 HEAD 可能落后，脚本会只对齐引用）；
    `TARGET` 是 `.last-deployed` 的祖先（发布已 rsync 未推送）→ 不回退，等 push；
    分叉 → fail 等人工；服务器已跟踪文件有未提交改动 → 拒绝快进。
  - **Node 要求 >= v22**（前端需要）。服务器当前 Node v20 → 自动更新会拒绝构建并写
    `last-error`、不快进、不重启线上；此期间上线仍需 Mac 执行 `./deploy/release.sh`
    （或先在服务器升级 Node 22 后自动更新即恢复）。
  - 失败写 `.git/wb-auto-update/last-error`，`journalctl -u wb-auto-update.service -n 50` 可查；
    拉取全部失败只记 `fetch-failures.log` 并下一轮重试（不刷 failed）。

## 视频红线

- **视频（mp4/mov/avi/mkv/webm）禁止入 git**（`.gitignore` 有规则 + pre-commit hook 双保险）。
- ai-news 视频放本地 `blog/content/videos/`，用 `./deploy/upload.sh` 或 `./deploy/release.sh` 上传。
- 历史教训：视频入库半年仓库膨胀到 57MB，被迫 filter-repo 清洗历史并强推。

## 服务器纪律

- **生产目录 `/opt/wb_ad` 禁止直接开发或改代码**。曾在服务器上直接写 daily-picks
  WIP 代码（未提交未记录），导致构建随机失败、排查半天。
- 需要在服务器上试验的东西：先在本地写，走 git + release.sh。
- 遗留 WIP 备份：`~/weibo/wb_ad_local_backups/daily_picks_server_20261231/`（含 ADR 0027）。

## 冲突解决规范（给 AI 助手）

解决 rebase/merge 冲突时，涉及 **UI 位置、产品语义、用户可见行为** 的取舍，
**先问用户、再动手**，不要按语义自行判断——曾把「账户收益」面板放进【分析】
标签页，用户预期是【笔记】，白跑一轮完整发布。

## 环境备忘

- 本地代理 127.0.0.1:7890（SSH 走 GitHub 已配 `~/.ssh/config` ProxyCommand）。
- 服务器：ubuntu@119.45.220.74，/opt/wb_ad，sudo 免密；更新锁 /run/wb-update.lock 属 root。
- 新 clone 后执行：`git config core.hooksPath .githooks`（启用大文件防护 hook）。
