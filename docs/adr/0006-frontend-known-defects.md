# ADR 0006：前端重构中发现的缺陷

- 状态：已处置（2026-12-11：缺陷 1/3/4 修复，缺陷 2 核实为不可触发、不改）
- 日期：2026-12-10
- 背景：R7/R8 拆分前端巨石组件时，把原本埋在 JSX 里的格式化与计算
  抽成纯函数，才有机会逐条核对。以下缺陷都是**拆分过程中暴露**的，
  不是拆分引入的——拆分前后行为完全一致。

## 处置结果一览

| 缺陷 | 结论 | 落地 |
|---|---|---|
| 1 负数 Y 轴 | 已修 | `currencyAxisFormatter` 按绝对值判断量级 + 符号前缀 |
| 2 periodLabel 混合推断 | 不改（不可触发） | 后端接口整批统一标记，加不变量测试固化 |
| 3 最新年度不校验年份 | 已修 | 汇总卡标签带出真实年份 |
| 4 数字阈值 0 被丢弃 | 已修 | `screenStocks` 改用存在性判断 |

## 处理原则

仍然遵循 ADR 0004 的口径：**不把缺陷当成契约锁进测试**。
但前端与后端有个差异：图表外观类缺陷难以用断言表达「应该长什么样」，
所以测试只锁「当前行为」，并在文件内标注该行为待修。
一旦修复，相关测试会变红——这是刻意设计的提醒机制。

## 缺陷 1：图表 Y 轴不处理负数，亏损公司轴标签爆炸

**位置**：`lib/company-view.ts` 的 `currencyAxisFormatter`

```ts
export const currencyAxisFormatter = (value: number): string =>
  value >= 100000000
    ? (value / 100000000).toFixed(0) + '亿'
    : value >= 10000
    ? (value / 10000).toFixed(0) + '万'
    : String(value)
```

**实测**：

| 输入 | 输出 | 说明 |
|---|---|---|
| 1,500,000,000 | `15亿` | 正常 |
| -1,500,000,000 | `-1500000000` | 应显示 `-15亿` |
| 50,000,000 | `5000万` | 正常 |
| -50,000,000 | `-50000000` | 应显示 `-5000万` |

**影响**：三次判断都基于 `value >= 正阈值`，负值一律落到最后的
`String(value)`。当公司出现亏损（净利润为负），
`AnnualRevenueChart` 的 Y 轴下界会变成负数，刻度显示成
`-1500000000` 这样的完整数字，把轴标签区撑开、图被压缩。

触发条件不罕见：亏损年份的公司、或者营收与净利量级差距大的公司
（Y 轴自适应范围跨到负区）。

**修复方式**（2026-12-11 已执行）：

```ts
const currencyAxisFormatter = (value: number): string => {
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 100000000) return sign + (abs / 100000000).toFixed(0) + '亿'
  if (abs >= 10000) return sign + (abs / 10000).toFixed(0) + '万'
  return String(value)
}
```

测试 `tests/company-view.test.ts` 原有一条锁定「负值不缩写」当前行为的
断言，已改为期望行为（`-5万` / `-15亿`）。此修复让亏损公司的轴标签不再撑爆图表区。

## 缺陷 2：季度图的 periodLabel 由全局推断，混合数据会误标

**位置**：`app/company/[code]/page.tsx`

```ts
const periodLabel = quarterly.some((item) => item.period_type === 'half_year')
  ? '半年度'
  : '单季度'
```

**问题**：只要有一期是 `half_year`，整个页面（包括**年度**表头之外的
季度表、季度图标题）都标成「半年度」。若某公司早期只有半年报、
近年改为季报，会得到「半年度详细数据」标题下排列着 Q1~Q4 的表格。

**影响范围**：港股普遍只有半年报，不会触发；A 股与美股通常是纯季报，
也不会触发。只有「历史半年报 + 近年季报」的公司会踩到。

**定性结论（2026-12-11）：不改，当前架构下不可触发。** 核查数据流：

1. 前端季度数据唯一来源是 `getQuarterlyMetrics` → 后端 `/api/metrics/quarterly`；
2. `app/services/metrics.py` 的 `MetricsService.quarterly` 用整批
   `is_half_year = any(report_type.startswith("h"))` 给**所有行**打同一个
   `period_type`，不存在「一批里既有 quarter 又有 half_year」的输出。

因此前端 `quarterly.some(...)` 收到的输入天然一致，不会误标。按 ADR 开头
「不把过度设计当修复」的口径，此处不改前端代码。改为在后端加不变量测试
`tests/test_quarter_period_invariant.py`：即便库里混入 q1 与 h1 记录，
接口仍返回统一标记；若未来有人改成按行标记，该测试变红，届时再重新评估
前端推断逻辑。

## 缺陷 3：汇总卡的「最新年度」不校验年份是否为今年

**位置**：`lib/company-view.ts` 的 `buildSummaryCards` + 调用处
`const latest = metrics[metrics.length - 1]`

**问题**：`metrics` 按年份升序，取最后一个即「最新有数据的年度」。
卡片文案写的是「营业收入（最新年度）」，但若该公司最新数据停留在
2022 年，页面会显示 2022 年的数字却称之为"最新"，没有任何"数据陈旧"
提示。

**影响**：对财报更新及时的公司无影响；对已退市、停止披露的公司，
会让人误以为是当期数据。

**修复方式**（2026-12-11 已执行）：采用「标签后追加真实年份」的最小改法。
`buildSummaryCards` 六张卡标签由「（最新年度）」改为带出 `latest.year`，
如「营业收入（2022年度）」。选它而非「数据超过 18 个月才提示」的原因：
后者需要引入当前日期判断、阈值（18 个月）也是产品口径，改动更大；追加年份
对所有公司都准确、无歧义，且天然解决了陈旧数据冒充当期的问题。
测试 `tests/company-view.test.ts` 新增用例断言年份取自传入指标而非当前日期。

## 缺陷 4：选股器数字阈值 0 被丢弃，字符串 '0' 却正常下发

**位置**：`lib/api/screener.ts` 的 `screenStocks`

```ts
if (params.gross_margin_min) query.set('gross_margin_min', String(params.gross_margin_min))
if (params.net_margin_min) query.set('net_margin_min', String(params.net_margin_min))
if (params.revenue_yoy_min) query.set('revenue_yoy_min', String(params.revenue_yoy_min))
if (params.end_year) query.set('end_year', String(params.end_year))
```

**问题**：用真值判断代替存在性判断。JS 里 `0` 是 falsy，`'0'` 是 truthy，
于是同一份数据因类型不同而行为不一致：

| 传入 | 是否下发 | 用户意图 | 实际效果 |
|---|---|---|---|
| `gross_margin_min: 0` | ❌ 丢弃 | 毛利率 ≥ 0（只排除负毛利） | 不限（含负毛利） |
| `gross_margin_min: '0'` | ✅ 下发 | 同上 | 正确 |
| `end_year: 0` | ❌ 丢弃 | 理论上无意义 | 无影响 |

**影响**：表单里的 input 默认产出字符串，所以实际点击路径通常拿到 `'0'`，
不会触发。但 `screenStocks` 的签名允许 `string | number`，
任何直接传数字的调用方都会踩到——这是一个「类型允许、行为不对」的陷阱。

**口径确认（2026-12-11）**：核查表单 `app/screener/page.tsx`，三个阈值走
固定档位下拉（`GROSS_MARGIN_OPTIONS` 10~100、`NET_MARGIN_OPTIONS` /
`REVENUE_YOY_OPTIONS` 5~45.5），**不产生空字符串**；`screenStocks` 的类型签名虽
允许 `string | number`，但调用方只有此表单一处。因此「空字符串 = 不限」
在 UI 层成立，采用 `!== undefined && !== ''` 判断安全。

**修复方式**（2026-12-11 已执行）：抽出 `setIfPresent`，四个阈值统一用
存在性判断，数字 0 与字符串 '0' 都下发，空字符串与 undefined 不下发。
测试 `tests/api-client.test.ts` 原「数字 0 被丢弃」的锁定用例已改为正向断言，
并补一条「undefined / 空字符串不下发」用例。

## 现状（2026-12-11 收尾）

四处全部处置完毕，全部先改测试跑红、再改实现跑绿：

- 缺陷 1：`tests/company-view.test.ts` 的负值断言改为期望缩写值。
- 缺陷 2：**不改代码**；新增后端不变量测试
  `tests/test_quarter_period_invariant.py` 固化「整批统一标记」契约。
- 缺陷 3：`tests/company-view.test.ts` 六张卡标签断言改为带真实年份，
  并补「年份取自指标而非当前日期」用例。
- 缺陷 4：`tests/api-client.test.ts` 数字 0 用例改为正向断言，
  补「undefined / 空字符串不下发」用例。

处置后全量门禁 `./scripts/ci.sh` 通过（后端 255、前端 182 测试）。
