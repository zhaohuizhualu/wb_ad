# ADR 0007：引入轻量 schema 迁移版本管理

- 状态：已采纳并实施（R10）
- 日期：2026-12-10

## 背景

`ensure_schema()` 原为「`create_all` 建表 + 手写幂等 ALTER 补列」。它能工作，
但有两个问题：

1. 没有版本记录，无法回答「这个库跑到哪个版本」；
2. 补列逻辑裸写在 `database.py`，新增变更只能继续往里堆 ALTER，
   没有顺序、没有描述、无法跳过已应用的步骤。

ADR 0005 曾判断「当前引入 Alembic 成本高于收益」，触发升级的条件是
改列类型、重命名列或回填数据。R10 复核：当前所有 schema 变更仍只有
**加列**一类，因此不引入 Alembic，改用轻量版本表方案。

## 决策

新增 `app/infra/migrations.py`：

- 一张 `schema_migrations` 表，主键 `version`，记录已应用的版本号与说明、时间。
- `MIGRATIONS` 是有序列表 `(版本号, 说明, 迁移函数)`，新增变更追加新项，
  版本号只增不改。
- 每个迁移以「列不存在才 ALTER」实现幂等，对全新库 / 半新库 / 已迁移库都安全；
  表不存在时跳过（建表仍由 `create_all` 负责）。
- `run_migrations(engine)` 按序应用未执行版本并记录；重复调用不报错。
- `ensure_schema()` 改为 `create_all` 后调用 `run_migrations`。

## 为什么不用 Alembic

- 引入 Alembic 需要迁移脚本目录、env.py、alembic.ini、revision 链管理，
  对一个「只有加列、表结构稳定、变更频率低」的 SQLite 单库是显著开销。
- 轻量方案用约 90 行代码覆盖了当前全部需求：版本可查、按序、幂等、可追加。
- 升级触发条件保持 ADR 0005 的口径：出现改列类型、重命名列、回填数据、
  或需要回滚时，再迁移到 Alembic。届时本模块的两个迁移函数可平移为初版 revision。

## 验证

- `tests/test_migrations.py`：6 条行为测试，覆盖建表、加列、数据保留、
  幂等、版本记录、空库跳过；先红后绿。
- `tests/test_schema_equivalence.py`：6 张历史表 DDL 等价契约仍全绿，
  新版本表不影响业务表结构。
- 全量后端测试 248 通过（原 242 + 6）。
- 结构棘轮 `test_structure_ratchet` 通过：新模块 90 行，未突破任何上限。

## 后果 / 约束

- 新增 schema 变更必须追加到 `MIGRATIONS`，不得再直接改 `ensure_schema()`。
- 迁移函数必须幂等且保留已有数据；破坏性变更（改类型/重命名/回填）
  超出本方案能力，按上文触发条件升级到 Alembic。
- `schema_migrations` 表由迁移自己创建，无需 ORM 模型；它不参与业务读写。
