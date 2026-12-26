# ADR 0017：统一指标目录与公司页扩展指标按需加载

- 状态：已接受
- 日期：2026-12-26
- 署名：workbuddy

## 背景

公司财务页原先的指标是硬编码在页面里的：营收/毛利/净利/利润率等核心指标所有公司都有；股息率、分红总额两张图则按「是否 A 股代码」自动出现。用户希望在更高一层统一管理指标：

1. 所有指标集中登记，知道哪些是每个公司共有的**标配**，哪些是**扩展**；
2. 扩展指标只在适用市场的公司页里，通过下拉菜单**按公司单独加载**，不再由后端/页面隐式判断自动展示；
3. 不同公司各自记住自己要加载的扩展指标，手机端也能方便操作。

## 决策

### 后端：单一指标目录（`domain/metric_catalog.py`）

- 所有指标在领域层只登记一次，字段统一为：`key / label / description / unit / category / scope / default / markets`。
- 标配（`default=true`）：`revenue`、`gross_profit`、`net_profit`、`gross_margin`、`net_margin`、`free_cash_flow`、`revenue_yoy`、`gross_profit_yoy`、`net_profit_yoy`，`markets=[]` 表示全市场通用。
- 扩展（`default=false`）：`dividend_yield`（历年股息率）、`dividend_amount`（历年分红总额），`markets=["A股"]`，与现有分红数据源只覆盖 A 股的事实一致。
- `available_optional_metrics(code)` 按 `detect_market(code)` 过滤；`normalize_selection(code, keys)` 负责去重、按目录顺序重排并返回非法 key，服务层据此拒绝。

### 持久化与 API

- 新表 `company_metric_selections`（`id / code / metric_key / created_at`，`(code, metric_key)` 唯一约束）记录每家公司已加载的扩展指标；新建表由 `create_all` 完成，不触碰既有表结构（符合 ADR 0007 边界）。
- 分层：`repositories/metric_selection.py` → `services/metric_catalog.py` → 复用 `api/metrics.py`；服务不感知 HTTP，不存在公司抛 `NotFoundError(404)`，未知/不适用指标抛 `InvalidRequestError(400)`。
- API：
  - `GET /api/metric-catalog`：完整指标目录；
  - `GET /api/companies/{code}/metric-selection`：返回 `{code, default_metrics, optional_metrics, selected}`，其中 `optional_metrics` 已按公司市场过滤，读侧也过滤失效 key；
  - `PUT /api/companies/{code}/metric-selection`：body `{selected: [...]}` 整体替换，`selected` 必填，避免漏字段被误当成清空。
- 一处更新两处生效：后端只接收目录内且对该市场可用的 key，前端下拉选项也由同一份 `optional_metrics` 生成。

### 前端：指标中心与按需渲染

- `lib/metric-center.ts` 纯函数：过滤尚未加载的选项、追加/移除 key（不修改原数组）、展示名回退。
- `useCompanyMetrics(code)` 负责加载配置、保存选择（非乐观更新：失败保留原选择并提示）；初始加载失败不影响公司页主流程，只在指标中心报错。
- `components/company/MetricCenter.tsx`：原生 `<select aria-label="加载扩展指标">` + 已加载指标标签（可单个移除）。原生控件在手机端直接唤起系统选择器，不需要额外浮层；手机端纵向排列、桌面端下拉靠右。无可用指标时下拉禁用并显示「暂无可加载指标」。
- 公司页仅在选中对应 key 后才启用 `useDividendYield` 请求并渲染 `DividendYieldChart` / `DividendAmountChart`，两张图各自独立判断；已选但无可展示数据时显示空态，不静默消失。
- 现有 `dividend-view.ts` 的口径纯函数保持不变，仅把「是否渲染」的开关从市场判断改为公司选择。

## 后果

- 节假日/数据源口径不变：股息率与分红总额仍只在 A 股可用，港美股目录里能看到的扩展指标为空。
- 茅台等 A 股公司不再默认出现股息图，需要在「扩展指标」下拉里按需加载；选择持久化到服务端，手机和电脑访问同一份配置。
- 未来新增指标只需在目录登记并补对应渲染组件；若要做「标配指标也可开关」，可在同表上扩展选择规则，不必改接口形态。
- 目录接口与选择接口目前没有独立管理后台，管理动作仍是代码层登记；个人使用场景下足够，出现多用户/可视化配置需求时再补。
