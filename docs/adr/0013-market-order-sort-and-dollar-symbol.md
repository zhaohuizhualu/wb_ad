# ADR 0013：明细表格按市场排序 + 美元符号简化为 `$`

- 状态：已采纳并实现
- 日期：2026-12-26
- 背景：ADR 0011 / 0012 合并后的四个明细板块（持仓、已清仓股票、已清仓期权、股息）
  原先「跨市场按人民币金额降序」；用户反馈改为**按市场排序**，并要求美元符号去掉 `US` 前缀。

## 决策

### 1. 排序口径：按市场顺序，组内稳定

- `lib/portfolio-calc.ts` 新增 `sortByMarket(items, marketOrder = MARKET_OPTIONS)`：
  按 `A股 → 港股 → 美股` 顺序排列，组内保持原相对顺序（稳定排序），
  预置顺序之外的市场排在末尾，不修改入参；
- 四个合并板块（ HoldingsTable / ClosedStocksSection / ClosedOptionsSection / DividendPanel ）
  统一改用 `sortByMarket(filtered)`，取代先前的 `sortHoldingsByCnyMarketValue` / `sortByCnyAmount`；
- 市场筛选、联动汇总与明细原币显示口径均不变（见 ADR 0011 / 0012）；
  旧的按人民币金额排序纯函数保留，供既有单测契约使用，不再被页面调用。

### 2. 美元符号：`US$` → `$`

- `lib/portfolio-format.ts::getMarketCurrency('美股')` 返回 `$`（港股仍为 `HK$`，A股仍为 `¥`）；
- 由于所有资产页明细、汇总行与录入表单都通过该函数取符号，一处改动全局生效，
  避免出现「原币汇总 `$`、明细 `US$`」的不一致。

## 验证

- 纯函数单测：`sortByMarket` 按市场顺序（与金额大小无关）、组内稳定、未知市场排最后、不改入参；
  `getMarketCurrency('美股')` 期望 `$`；
- 四个组件各新增「按市场顺序排列，与金额大小无关」的 DOM 行顺序断言，并把 `US$` 期望更新为 `$`；
- 变异验证：恢复按金额排序 / 恢复 `US$` 均能捕获失败用例；
- `scripts/ci.sh` 中前端 Vitest、tsc、next build 与后端测试通过（后端结构棘轮为远端既有回退）。
