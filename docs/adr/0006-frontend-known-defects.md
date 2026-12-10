# ADR 0006：前端重构中发现但未修复的缺陷

- 状态：已记录，待决策
- 日期：2026-12-10
- 背景：R7/R8 拆分前端巨石组件时，把原本埋在 JSX 里的格式化与计算
  抽成纯函数，才有机会逐条核对。以下缺陷都是**拆分过程中暴露**的，
  不是拆分引入的——拆分前后行为完全一致。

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

**修复方式**（未执行）：

```ts
const currencyAxisFormatter = (value: number): string => {
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (abs >= 100000000) return sign + (abs / 100000000).toFixed(0) + '亿'
  if (abs >= 10000) return sign + (abs / 10000).toFixed(0) + '万'
  return String(value)
}
```

**为什么不现在修**：这是用户可见的图表外观变化。按护栏，
外观口径变更需要先确认，不宜夹在结构位移提交里。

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

**状态**：未复现真实案例，仅从代码路径推断。修复需要先确认
上游是否真的存在这种混合序列，否则属于过度设计。

## 缺陷 3：汇总卡的「最新年度」不校验年份是否为今年

**位置**：`lib/company-view.ts` 的 `buildSummaryCards` + 调用处
`const latest = metrics[metrics.length - 1]`

**问题**：`metrics` 按年份升序，取最后一个即「最新有数据的年度」。
卡片文案写的是「营业收入（最新年度）」，但若该公司最新数据停留在
2022 年，页面会显示 2022 年的数字却称之为"最新"，没有任何"数据陈旧"
提示。

**影响**：对财报更新及时的公司无影响；对已退市、停止披露的公司，
会让人误以为是当期数据。

**修复建议**（未执行）：在卡片标签后追加年份，或在数据超过 18 个月时
显示「数据截至 2022 年」标记。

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

**修复方式**（未执行）：

```ts
if (params.gross_margin_min !== undefined && params.gross_margin_min !== '') {
  query.set('gross_margin_min', String(params.gross_margin_min))
}
```

**为什么不现在修**：需要先确认空字符串在 UI 层的语义（清空输入框是否等于
「不限」）。若等于，则判断条件应是 `!== undefined && !== ''`；
若不等，则应改成 `!== undefined`。这是产品口径问题，不是代码问题。

## 现状

四处均为**未修复**，且未写「断言正确行为」的测试：

- 缺陷 1 有一条 `currencyAxisFormatter(-50000) === '-50000'` 的测试，
  注释明确标注这是当前行为而非期望行为，修复时应连同测试一起改。
- 缺陷 2、3 无测试覆盖，因为当前没有能触发它们的构造数据。
- 缺陷 4 在 `tests/api-client.test.ts` 有两条用例，分别锁定
  「数字 0 被丢弃」与「字符串 '0' 正常下发」这对不对称行为。
  修复后这两条会同时变红，届时改成正向断言。
