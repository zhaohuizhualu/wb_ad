# ADR 0002：后端目标分层与依赖方向

- 状态：已采纳
- 日期：2026-12-10

## 背景

ADR 0001 确立了 `api → services → domain` 的单向依赖，但落地时暴露出更细的问题：

1. `api/valuation.py` 1105 行里同时存在「HTTP 抓取 + 字段解析 + 领域计算 + 路由 + SQL」，
   只靠 services 一层无法安放「外部接口适配」这种易变代码。
2. `tasks/scheduler.py` 里塞着「抓取 → 算指标 → 落库」的业务流程，并被 api 模块反向引用，
   形成 `api ↔ tasks` 双向依赖。
3. 4 个 api 模块各自直接 `db.query(...)`，`Depends(get_db)` 只解决了会话来源，
   没有解决「谁可以写查询」。
4. `domain` 里的盈亏计算与 `api` 里的盈亏计算混在一起，改四舍五入要翻两个文件。

## 决定

在 `services` 与 `domain` 之间补两个层，形成五层单向结构：

```
api        路由与 HTTP 契约：参数校验、调用 service、返回 DTO。不写 SQL、不写业务判断
  │
services   用例编排：组合 repo / infra / domain，抛领域错误。不 import fastapi
  │
  ├──► repositories   唯一可写 db.query 的层：只做取/存，不做业务判断
  ├──► infra          外部系统适配（HTTP/编码/字段位置）。不依赖 service/domain 之外的业务层
  └──► domain         纯规则与计算，零 I/O，不 import fastapi/sqlalchemy/requests
```

关键约束（可 grep 验证）：

| 约束 | 验证方式 |
|------|----------|
| api 不出现 `db.query` | `grep -rn '\.query(' app/api` 应为空 |
| api/tasks 不互相 import | `grep -rn 'from app.tasks' app/api`、`grep -rn 'from app.api' app/tasks` 应为空 |
| domain 不依赖框架 | `grep -rn 'fastapi\|sqlalchemy\|requests' app/domain` 应为空 |
| 错误映射集中一处 | `main.py` 的 `DomainError` 处理器；service 只抛语义错误 |

## 目录职责

| 目录 | 职责 | 规模现状 |
|------|------|----------|
| `api/` | 11 个模块，仅声明路由 | 合计 495 行，单文件 ≤126 |
| `services/` | 用例：portfolio / valuation / screener / companies / company_data / metrics / business_updates / dividends / decision_logs / closed_positions / fx | 单文件 ≤373 |
| `repositories/` | 7 个模块：portfolio / closed_position / dividend / decision_log / company / metrics / kline_cache | 单文件 ≤60 |
| `infra/` | market_data / fundamentals / kline / screener_source / financials(+_a_share/_hk/_us) / common | 单文件 ≤314 |
| `domain/` | securities / pnl / valuation / screening / metrics / errors | 单文件 ≤177 |
| `tasks/` | 只注册定时任务并调用 service | 61 行 |

## 为什么 infra 与 repositories 分开

- `repositories` 的变更是**数据结构变更**（加列、改索引），影响迁移与线上库。
- `infra` 的变更是**上游接口变更**（东财改字段、腾讯改编码），只影响解析。
- 两者混在一起时，一个上游改版会连带触发对持久化的 review，反之亦然。
  分开后 PR 的影响面可以直接从目录判断。

## 后果

- 正面：api 层可读性大幅提升（`valuation.py` 1105 → 34 行）；业务口径集中到 domain 可单测；
  「改上游解析」与「改业务规则」不再互相干扰。
- 负面/债务：
  1. 文件数与间接层增加，简单 CRUD 也要跨 3 个文件（这是分层成本，接受）。
  2. `infra/financials.py` 已于 R5 按 A股/HK/US 拆成三个适配器模块，
     门面 `EastMoneyFetcher` 接口不变；**超 400 行的文件由 1 个降为 0 个**，
     最大文件从 480 行降到 314 行（`services/valuation.py`）。
     剩余最高圈复杂度 28 在 `financials_a_share.py::fetch_a_share`，
     由 51 条固定报文测试守着，可后续按报表类型再细分。
- 未纳入本轮：前端（`portfolio/page.tsx` 1311 行）与深色模式的语义 token 化，见 ADR 0005。

## 门禁

- `pytest` 全绿（242 条）。
- `scripts/metrics.py --check`：最大文件行数、最高圈复杂度、超限文件数不得回退。
- 路由快照 `tests/test_api_surface.py`：39 条路由，增删必须显式改快照。

## 解析层测试覆盖（W1/W2 补齐后）

此前 `market_data` 与 `kline` 已有解析测试（`test_valuation_sources.py` /
`test_infra_helpers.py`），但下面三个模块**一次测试都没有**，本轮补齐：

| 模块 | 行数 | 新增测试文件 | 用例数 | 变异验证 |
|------|------|--------------|--------|----------|
| `infra/financials.py` | 480 | `test_financials_parsing.py` | 51 | 10/10 捕获 |
| `infra/fundamentals.py` | 239 | `test_fundamentals_parsing.py` | 37 | 10/10 捕获 |
| `infra/screener_source.py` | 154 | `test_screener_source.py` | 25 | 5/5 捕获 |

「变异验证」= 故意改坏被测逻辑，确认测试变红。只跑绿不看有效性的测试等于没有测试，
因此新增解析测试一律附变异验证结果。第一轮 15 个变异点曾有 4 个漏网，
暴露出「测试数据没触发目标分支」的盲区，补测后全部捕获——
这个过程本身说明变异验证不是形式主义。
