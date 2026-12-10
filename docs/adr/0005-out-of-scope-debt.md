# ADR 0005：本轮重构的范围外债务

- 状态：已记录，待排期
- 日期：2026-12-10

本轮（W0-W5）范围限定在**后端**。以下债务明确不在范围内，记录以便后续排期时
不会重复讨论「为什么当时没做」。

## 1. 前端单文件过大

| 文件 | 行数 | 问题 |
|------|------|------|
| `financial-dashboard/frontend/app/portfolio/page.tsx` | 1311 | 状态、请求、渲染、交互混在一个组件 |
| `financial-dashboard/frontend/app/company/[code]/page.tsx` | 661 | 同上 |
| `financial-dashboard/frontend/lib/api.ts` | 577 | 手写 fetch 封装，缺类型收敛 |

拆分前置条件：**当前前端没有任何自动化测试**。直接拆 UI 无法验证回归，
因此第一步应是引入 Playwright 冒烟（三页可渲染 + 关键数字存在），
再按「先抽 hooks → 再拆展示组件」的顺序做。

## 2. 深色模式仍是补丁式实现

现状：`globals.css` 里用 `.dark .bg-blue-50 { ... }` 这类选择器逐个覆盖具体色阶，
共约 120 行枚举。后果是**新增任何颜色类都不会自动适配深色**，必须记得回来改这个文件。

正确做法是语义化 design tokens（`--surface` / `--text-primary` / `--text-muted` /
`--border` / `--up` / `--down`），组件用 `bg-surface` 这类语义类。
这是一次纯样式重构，同样需要视觉回归手段（截图比对）才能安全进行。

## 3. `infra/financials.py` 待拆

480 行、`_get_a_share_data` 圈复杂度 28，且**完全没有解析层测试**。
（此项已由 R5 清偿：补 51 条固定报文测试后按市场拆分，超 400 行文件归零。）
它处理的是三套口径不同的财报接口（A 股累计、美股单季、港股半年），
拆错不会抛异常，只会算错指标。

拆分前置条件：为三套解析各补一组固定报文测试（参考 `tests/test_valuation_sources.py` 的做法），
然后按市场拆成 `financials/a_share.py` / `financials/hk.py` / `financials/us.py`。

## 4. 未引入数据库迁移框架

`ensure_schema()` 仍是「建表 + ALTER 补列」。表结构稳定、变更频率低，
当前引入 Alembic 的成本高于收益。触发升级的条件：出现需要改列类型、
重命名列或回填数据的变更。

## 优先级建议

1. `infra/financials.py` 补测试并拆分（有明确正确性风险）
2. 前端 Playwright 冒烟 → portfolio 页拆分（可维护性收益最大）
3. design tokens（体验债务，无正确性风险）
4. 数据库迁移框架（按需触发）
