# ADR 0016：资产页标签化分层与投资笔记

- 状态：已接受
- 日期：2026-12-26
- 署名：workbuddy

## 背景

资产页（`/portfolio`）原先是一层平铺：持仓总览、清仓总览、股息总览、年度对比、决策日志、添加表单、持仓明细、已清仓记录、股息明细、汇率信息自上而下全部堆在同一页，手机上需要长距离滚动，且新内容没有位置可放。用户提出两点扩展：

1. 增加**持仓在各市场的分布情况**；
2. 增加**关于个股的投资笔记**，但不要与原有内容平铺混在一起。

希望用顶部标签或侧边栏承载多个分区，并且用户经常用手机访问，需要兼顾小屏。

## 决策

### 顶部粘性标签栏（6 个分区）

- 标签固定为：`总览 / 持仓 / 清仓 / 股息 / 分析 / 笔记`，定义在 `lib/portfolio-tabs.ts`，同时导出 `resolvePortfolioTab(hash)` 与 `tabHash(key)`。
- 标签状态同步到 `location.hash`（`#overview`、`#notes` …），初始打开时由 hash 决定标签；未知 hash 回退 `overview`。使用 hash 而非 query 参数，避免改动服务端路由与静态渲染。
- 统一使用顶部粘性标签栏（不另建桌面侧边栏）：手机横向可滑动、隐藏滚动条，桌面为一排 pill；一套结构两处尺寸一致，减少双导航维护。
- 各分区内容：
  - 总览：持仓/清仓/股息三个摘要 + **市场分布** + 汇率参考；
  - 持仓：添加持仓表单（展开时显示）+ `HoldingsTable`；
  - 清仓：`ClosedSummary` + 已清仓股票/期权板块；
  - 股息：`DividendSummary` + `DividendPanel`；
  - 分析：`YtdComparePanel` + `DecisionLogPanel`；
  - 笔记：`InvestmentNotesPanel`。
- 顶部操作保留「刷新股价」与「添加持仓」；点击「添加持仓」自动切到持仓标签并展开表单。

### 市场分布（纯函数 + 无图表库）

- `lib/portfolio-distribution.ts` 的 `calcMarketDistribution(items, summary)`：
  - 输出顺序 A股 → 港股 → 美股，非标准市场按出现顺序排末尾，仅返回有持仓的市场；
  - 原币市值合计 + 折人民币市值（复用 `getMarketRate`），占比基于折人民币总市值，禁止跨币种直接相加；
  - 成本 `avg_cost × shares`，浮盈仅对「现价与成本齐全」的标的计算并扣手续费，口径与 `calcHoldingsTotals` 一致；
  - 缺价持仓市值按 0 计但仍计只数；总市值为 0 时占比为 `null`（不产生 NaN）。
- 展示用纯 CSS 堆叠条 + 市场卡片（`sm:grid-cols-3`，手机单列），不引入图表依赖，SSR/测试稳定。

### 投资笔记（全栈新功能）

- 新表 `investment_notes`：`id / code / name / title / content / created_at / updated_at`；`code`、`name` 可空（行业随笔可不关联个股），`title`、`content` 必填；由 `create_all` 建表（不涉及既有表，符合 ADR 0007 边界）。
- 分层：`repositories/investment_note.py` → `services/investment_notes.py`（校验与时间戳格式化）→ `api/investment_notes.py`，向 `main.py` 注册路由。
- API：`GET /api/investment-notes?code=`、`POST /api/investment-notes`、`PUT /api/investment-notes/{note_id}`、`DELETE /api/investment-notes/{note_id}`。
  - `code` 去空格并转大写，空串视为不关联；空标题/空正文返回 400，不存在返回 404，空更新返回 400；
  - 列表按 `created_at DESC, id DESC` 排序；`created_at / updated_at` 输出 `YYYY-MM-DD HH:MM:SS` 字符串。
- 前端：`lib/api/investmentNotes.ts` + 类型 `InvestmentNote`；`InvestmentNotesPanel` 自包含加载/新建/编辑/删除，支持关键词搜索（标题/正文/股票名）与按关联个股筛选；表单的关联个股下拉来自「当前持仓 + 已清仓股票」并由页面传入，已存在于笔记中的代码也会补入选项。

### 移动端适配

- 资产页容器 `px-4 sm:px-6`、标题 `text-2xl sm:text-3xl`，标签栏与操作按钮允许换行/横向滚动；
- 持仓、清仓等表格组件原有 `overflow-x-auto` 保留，手机端表格内横向滚动而非撑破页面；
- 全局顶部导航改为「品牌 `shrink-0` + 链接区横向可滚动」，小屏下不会挤压品牌或把整页撑宽。

## 后果

- 页面从「一页到底」变为按任务分区的 6 个标签，新增内容（市场分布、投资笔记）各有归属；刷新/分享链接可停留在同一标签。
- 投资笔记目前为自由文本 + 单一个股关联，不含富文本、附件、标签与全文服务端搜索；筛选在前端完成，适合个人笔记量级，后续量大时可下沉为查询参数。
- 市场分布只按「市场」维度汇总；如后续增加行业/资产类别维度，可复用同一纯函数框架扩展。
