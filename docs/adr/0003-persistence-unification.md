# ADR 0003：持久化统一到 SQLAlchemy，DDL 单点化

- 状态：已采纳
- 日期：2026-12-10

## 背景

同一个 `data/db.sqlite3` 上并存两套访问方式：

| 方式 | 涉及模块 | 特点 |
|------|----------|------|
| SQLAlchemy ORM | companies / metrics / business_updates | 有模型、有事务 |
| 裸 `sqlite3` | portfolio / closed_positions / dividends / decision_logs / valuation(kline) | 手写 DDL、手写 `PRAGMA table_info` 补列、每个请求都 `CREATE TABLE IF NOT EXISTS` |

裸 sqlite 一侧的具体问题：

1. **建表语句分散在 4 处**，字段补齐靠「列不存在就 ALTER」，没有版本概念。
2. **列名到下标靠 `dict(zip(FIELDS, row))` / `SELECT *` + 列映射**，加一列就可能错位。
3. **事务边界不清晰**：`commit` 散落在各 handler 中，异常路径靠 `conn.close()` 兜底。
4. **同一张 `portfolio` 表被两种方式读**（valuation 的 YTD 用 `SELECT ... FROM portfolio`），
   一旦列定义变化，两处行为可能不一致。

## 决定

1. 为 6 张遗留表补 ORM 模型（`portfolio` / `closed_stocks` / `closed_options` /
   `dividends` / `decision_logs` / `kline_cache`），表名与列名**保持不变**（线上库已有数据）。
2. 建表收敛到 `ensure_schema()` 一处，且 `ensure_schema` 自己 import 模型，
   不再依赖调用方的 import 顺序。
3. 新增 `repositories/` 层，成为唯一可写 `db.query` 的地方。
4. 删除全部裸 `sqlite3` 连接与手写 `CREATE TABLE`。

## 风险与对策（这是本次最关键的决定）

迁移真正的危险不是「代码改错报错」，而是**在已有生产库上静默丢数据**：
列类型亲和性、可空性、默认值、主键自增、唯一约束任意一处不一致，
新建的空库都正常，只有线上库会出问题。

对策：**先冻结旧结构，再迁移**。

- 迁移前用旧代码在临时库上跑一遍建表，导出结构快照
  → `tests/fixtures/legacy_schema.json`（一次性生成，之后视为契约）。
- `tests/test_schema_equivalence.py` 逐表逐列断言 ORM 建出的结构与快照一致：
  列集合、类型亲和性、`notnull`、`default`、`pk`、唯一索引、`AUTOINCREMENT`。
- 因此**修改这 6 个模型等于修改线上库结构**，必须显式更新快照并配套数据迁移脚本。

两处刻意的归一化（已在测试中注释）：SQLite 对 `INTEGER PRIMARY KEY` 恒报 `notnull=0`，
ORM 会显式生成 `NOT NULL`，语义相同，按主键归一后比较。

## 后果

- 正面：一套访问方式；DDL 单点；事务边界由 `get_db` 与 repository 管理；
  加列只需改模型 + 补迁移；`portfolio` 的两种读法合并为同一个 repository。
- 负面/债务：`ensure_schema` 仍是「建表 + 补列」的混合体，没有版本号；
  将来若表结构继续演进，应引入 Alembic 或显式的 `schema_version` 表。
  当前表结构简单、变更频率低，暂不引入迁移框架（引入成本 > 收益）。
- 兼容性：所有 HTTP 接口的路径与响应结构保持不变（`tests/test_api_surface.py`、
  `tests/test_api_endpoints.py` 覆盖）。`decision_logs` 的时间字段仍输出
  `YYYY-MM-DD HH:MM:SS` 文本，未变成 ORM 默认的 ISO 串。

## 验证

- 迁移前后 `pytest` 从 49 增至 122 条，其中 13 条为 schema 等价性契约。
- `ensure_schema()` 单独调用可建出全部 10 张表（不依赖其他模块 import）。
