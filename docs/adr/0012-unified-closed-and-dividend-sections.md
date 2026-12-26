# ADR 0012：已清仓股票 / 已清仓期权 / 股息明细合并为单一板块

- 状态：已采纳并实现
- 日期：2026-12-26
- 背景：承接 ADR 0011（持仓明细合并），用户要求「我的资产」页其余三个按市场拆分的明细区
  （已清仓股票、已清仓期权、股息收入）也各合并为一个板块，保持页面交互一致。

## 决策

### 1. 三个板块各自合并 + 市场列

- `app/portfolio/page.tsx` 移除 `marketOrder` 与按市场循环渲染，改为分别渲染
  `components/portfolio/ClosedStocksSection`、`components/portfolio/ClosedOptionsSection`，
  以及改造后的 `components/DividendPanel`；
- 三个表格（`ClosedStockTable` / `ClosedOptionTable` / `DividendRow`）均新增【市场】列，
  明细行的金额仍用**原市场货币**显示（`¥` / `HK$` / `US$`）；
- 跨市场排序统一按「人民币金额」降序、缺失排最后：`sortByCnyAmount`，
  分别取 `sell_total` / `close_total` / `total` 作为金额口径。

### 2. 统一的筛选行与联动汇总行

每个合并板块顶部两行与【持仓】板块一致：

- 第一行：市场下拉（默认「全部市场」，可选 A股 / 港股 / 美股），只影响当前展示，不持久化；
- 第二行：
  - 已清仓股票：成本 / 盈亏 / 收益率（成本取 `buy_total`，盈亏取 `profit`）；
  - 已清仓期权：保证金 / 盈亏 / 收益率（取 `margin` / `net_premium`）；
  - 股息明细：合计金额 / 记录条数。
- 汇总口径由 `marketScope` 统一提供：
  - 选定具体市场：只汇总该市场，**保持该市场原币**，不折算；
  - 默认「全部市场」：各市场按 `summary.exchange_rates`（当日实时汇率）折合人民币后相加，
    **统一用 ¥ 表示**并标注折算口径。

### 3. 录入表单与顶部总览

- `ClosedStockForm` / `ClosedOptionForm` 的 `market` 由必填 prop 改为表单内「所属市场」下拉
  （股票默认 A股、期权默认美股），合并后仍可为任意市场新增记录；
- 页面顶部「清仓」「股息」总览卡片（`ClosedSummary` / `DividendSummary`）保持不变，
  始终展示全市场折人民币汇总，不随明细筛选变化——与「持仓总览四卡」的既有边界一致。

### 4. 纯函数复用

`lib/portfolio-calc.ts` 抽出通用 `filterByMarket` / `sortByCnyAmount` / `marketScope` /
`calcScopedCostProfit`，`calcHoldingsTotals` 也复用 `marketScope`，避免四个板块各自实现汇率与筛选逻辑产生分叉。
新增 `calcClosedStockSectionTotals` / `calcClosedOptionSectionTotals` / `calcDividendSectionTotals`。

## 验证

- 纯函数单测：筛选、按人民币金额排序、三个板块各自的原币/折人民币汇总与 0 成本边界；
- 组件交互测试：`ClosedStocksSection` / `ClosedOptionsSection` / `DividendPanel` 各覆盖
  默认全部（市场列 + 原币明细 + ¥ 汇总）、筛选特定市场（原币汇总 + 行过滤）、切回默认；
- 变异验证：去掉汇率折算 / 让汇总忽略筛选，各捕获 9 个失败用例，恢复后 38 个相关用例全绿；
- 门禁：前端 Vitest 255 passed、`tsc --noEmit`、`next build`、后端 305 passed 均通过
  （后端结构棘轮为远端既有回退，与本次前端改动无关）。
