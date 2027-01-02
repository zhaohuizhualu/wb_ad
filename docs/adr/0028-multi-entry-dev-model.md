# ADR 0028: 多入口 Agent 开发模型与发布架构

日期：2026-12-31
状态：已实施

## 背景

- 所有功能开发都由 Agent 进行，入口分散：本地 Mac 调用 Claude、本地 Mac 调用
  workbuddy、手机调用 workbuddy。
- 旧模式：各入口把代码 push 到 GitHub，部署服务器每 2 分钟定时拉取 GitHub
  实现自动上线。
- 旧模式的三个致命伤（2026-12-31 故障复盘）：
  1. **GFW 不可控**：服务器拉 GitHub 必须依赖第三方镜像（ghfast.top 已死），
     直连被间歇性掐断，部署链路随机挂。
  2. **服务器成了第二开发环境**：网页端编辑（写博客、改持仓）直接改服务器文件，
     永远进不了 git，形成孤儿草稿；甚至在服务器上直接开发过 WIP 功能，
     构建随机失败、排查半天。
  3. **视频入库**：ai-news 日更视频随 git 流转，半年仓库膨胀 57MB。

## 决策

### 1. 代码开发：GitHub 是唯一代码真相源，发布收敛到 Mac 单一出口

```
手机 workbuddy ─┐
Mac workbuddy  ─┼─→ GitHub（所有入口都 push，GitHub 聚合一切代码）
Mac Claude     ─┘
                    │
Mac（主开发机）pull ── ./deploy/release.sh ──rsync──→ 服务器（不再拉 GitHub）
```

- 任意入口开发的代码要上线：在 Mac 上 `git pull && ./deploy/release.sh`。
- `release.sh` 一条龙：回收网页端编辑 → 测试 → 导出 git 干净源码 →
  服务器前置检查 → rsync → 远端构建重启 → 健康检查。
- 服务器上的 wb-auto-update 定时器停用：「push 即上线」被显式发布取代，
  换取部署链路彻底摆脱 GFW。

### 2. 网页端编辑：发布时自动回流 git（闭环）

网页端编辑改的是服务器上的文件，不经过任何 Agent，但它们是合法内容：

- **博客文章**（网页编辑器写 markdown 到 `blog/content/posts/`）：
  `release.sh` 每次发布前先跑 `sync_server_content.sh` 把新文章/改动拉回本地、
  commit + push——网页编辑最终都进 git，不再是孤儿。
- **持仓等数据**（写服务器 `db.sqlite3`）：发布前拉回本地（旧库自动备份），
  db 本身不入 git，本地副本始终与线上一致。
- 回流的文章在下一次 rsync 时与服务器内容一致，preflight 对
  `blog/content/posts/` 不做基线校验（由 sync 流程负责）。

### 3. 服务器纪律：preflight 守门

`server_preflight.sh` 在每次发布前校验服务器工作区与上次部署基线一致，
清单外/被修改的文件一律中止发布——防止 rsync --delete 静默吞掉服务器上的
未保存工作，也防止服务器再次变成第二开发环境。

### 4. 大文件红线

视频（mp4 等）禁止入 git（.gitignore + pre-commit hook 双保险），走 rsync
通道直传服务器（见 ADR 无：CLAUDE.md 视频红线一节，历史清洗记录在案）。

## 增补（2027-01-02）：恢复服务器自动拉取（作为兜底通道）

- 用户要求恢复「服务器自动拉取 GitHub 更新」。重新实现 `deploy/server_update.sh`
  （旧版在 0312f74 被删），`wb-auto-update.timer` 恢复为每 2 分钟触发。
- 与旧版的差别：只做 git fetch + 变更判定，构建/重启/健康检查全部复用 `server_apply.sh`
  （与 release.sh 同一执行路径）；多镜像兜底（直连 → gh-proxy.com → hk.gh-proxy.com，
  上次成功的源优先）；按生效文件范围决定重建哪些前端/依赖，纯文档/测试提交只对齐 HEAD；
  线上版本以 `.last-deployed` 为准，release.sh rsync 后 HEAD 落后时只对齐引用不重建。
- 约束：服务器 Node 版本低于 22 时拒绝构建（前端要求 >=22），写 `last-error` 不快进不重启，
  线上保持原状，由 release.sh 兜底；升级服务器 Node 后自动更新即完全生效。
- release.sh 每次发布前同步 deploy 下自动更新脚本，并由 rsync 排除清单保护；
  preflight 对这几个脚本不做基线校验（它们可能由自动更新推进到更新版本）。

## 后果

- 手机/workbuddy 的代码不能「push 即上线」，需 Mac 过一道——换取部署
  链路稳定与服务器环境纯净，值得。
- Mac 是唯一发布口，Mac 不在线时无法上线（可接受：发布是低频操作）。
- 服务器上写的博客文章最迟在下一次发布时进入 git（不是实时，可接受）。
- db.sqlite3 以服务器为准，本地改动会被发布时的回流覆盖（旧库自动留 .bak）。
