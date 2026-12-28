# ADR 0026：公司页「其他指标趋势」年度/季度切换落地

- 状态：已接受
- 日期：2026-12-28
- 署名：workbuddy

## 背景

线上公司子页面「其他指标趋势」及「ROE / ROIC / 资产负债率」趋势的年度/季度切换完全无响应：季度按钮被硬编码为 `available: false`（提示「该指标仅有年度数据」），年度按钮的 `onChange` 是空函数。后端 `/api/analysis/company/{code}` 也只提供年度序列。

同时，线上运行的公司页版本（含「其他指标趋势」下拉与周期切换）未进入 GitHub 仓库，服务器自动部署以仓库为准，需要在仓库内补齐该区块并让切换由真实数据驱动。

## 决策

### 后端：新增季度分析指标口径

- `domain/analysis_quarter.py`（纯规则，零 I/O）：
  - `core_quarter_rows` 把 `CoreMetric` 的 q1–q4/h1/h2 行映射为全站指标键，标签沿用个股页季度图（`2024Q1`、`2024H1`），并派生 `operating_cost = revenue - gross_profit`；
  - `merge_quarter_rows` 按 `(metric_key, period_label)` 去重，先出现者优先；`group_quarter_points` 归集按标签升序的点。
- `infra/analysis_source.py`：新增 `quarter_label` / `extract_quarter_rows` / `fetch_company_quarterly_metric_values`（10 分钟缓存，失败降级空列表）。复用年度同一份 `FIELD_MAPS` 与换算规则，跳过年报累计行：A 股取一季报/中报/三季报（`Q1`/`H1`/`Q3`），港股取中报（`H1`），美股取 `YYYY/Qn`。
- `services/analysis.py`：`company_metrics(code, period)` 在 `quarterly` 时合并本地单季 `CoreMetric` 与东财季度披露行；**东财行仅补齐 `CoreMetric` 未覆盖的指标键**，避免同一指标混用单季与累计两套口径。每条季度指标带 `period_type`（`quarter` / `half_year`）。
- `api/analysis.py`：`GET /api/analysis/company/{code}?period=annual|quarterly`，非法值 400；默认 `annual` 契约与年度点结构保持不变。

### 前端：统一周期切换组件与真实状态

- `lib/period-view.ts`：`periodAvailability`、`coreQuarterlyAvailability`、`periodButtonLabel`、`periodRangeText`、`resolvePeriodView`（季度无数据时安全回退年度）。
- `components/company/PeriodToggle.tsx`：年度/季度按钮，`aria-pressed`；无季度数据时禁用季度按钮并通过 `title` 给出原因；半年度披露公司显示「半年度」。
- `components/company/ExtraMetricSection.tsx`：新增「其他指标趋势」区块，下拉从 `/api/analysis/company/{code}` 取指标库；选中后按季度可用性驱动 `PeriodToggle`，切换时同步更新数据、横轴（`year` ↔ `label`）与区间统计；切换指标自动回到年度。
- `components/company/QualityTrendChart.tsx`：ROE / ROIC / 资产负债率趋势接入同样的切换。
- 现有营收、毛利率、同比增速三张年度图接入 `PeriodToggle`，与公司页其他趋势图行为一致。
- `lib/hooks/useCompanyAnalysis.ts`：年度先到位、季度随后补齐，季度请求失败只禁用季度按钮，不影响年度展示。

## 后果

- 各公司「其他指标趋势」不再是无响应的占位按钮：有季度数据的指标可一键切换并看到季度/半年度曲线；确实只有年度口径的指标明确禁用并说明原因，而不是静默失效。
- 后端 423 passed、前端 433 passed、`tsc --noEmit`、`next build` 通过；结构棘轮仅剩既有 5 项回退，本次无新增。
- 测试锁定：季度标签与年报过滤、core 优先与口径隔离、API 周期校验、按钮可用性与禁用原因、切换到季度的数据与横轴变化、切换指标后重置周期。
- 变异验证：把季度数据分支改为不可达后，前端 2 项关键测试失败，确认测试覆盖真实切换链路。
