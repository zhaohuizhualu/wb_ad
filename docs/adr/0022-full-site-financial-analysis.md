# ADR 0022：全站财务分析（候选指标库与开放检索）

- 状态：已接受
- 日期：2026-12-27
- 署名：workbuddy

## 背景

个股分析此前只覆盖统一指标目录的 11 项（9 项标配 + 2 项 A 股分红扩展），大量常用财务指标（ROE、ROA、资产负债率、周转天数、每股指标、估值倍数、现金流质量等）尚未纳入。用户希望先梳理缺失指标作为候选项，再把个股分析升级为**全站财务分析**：面向所有用户开放，输入任意指标名都能检索到定义、公式、覆盖公司、跨公司对比与历年趋势。

## 决策

### 两套目录各司其职

- 保留 `domain/metric_catalog.py` 的 11 项公司页目录及其 `CompanyMetricSelection` 按需加载契约不变，避免破坏既有个股页行为与测试。
- 新增 `domain/analysis_metrics.py` + `domain/analysis_catalog.py`：登记 **69 项全站候选指标**，分 10 类（规模 8、盈利 9、成长 9、偿债 8、营运 6、现金流 9、每股 6、分红 4、估值 8、复合 2）。每项含 `label / aliases / description / formula / unit / category / markets / status / source|reason`。
- `status="ready"`（53 项）：已有真实数据或可由东财三市场主指标字段映射获得；`status="planned"`（16 项）：已登记为候选，但缺稳定跨市场数据源或统一口径（如 EBITDA、EV、CAGR、杜邦拆解、历史估值分位），前端展示「待接入」与原因，**绝不返回伪造数值**。

### 纵向指标值存储与数据口径

- 新增 `CompanyMetricValue` 表（`UniqueConstraint(company_id, metric_key, report_year)`），按「公司 × 指标 × 年度」纵向存储，支持任意候选指标扩展；由 `Base.metadata.create_all` 建表，不影响历史表的 schema 等价契约。
- `infra/analysis_fields.py` 集中三市场字段映射（A 股 44 项、港股 32 项、美股 18 项）与换算规则，把上游差异封闭在防腐层：A 股 `JYXJLYYSR` 为比率需 ×100、股本需 ÷1e8 转亿股；港股 `TOTAL_ASSETS_TDAYS` 实为周转次数需换算为 `365 ÷ 次数`、市值为元需 ÷1e8 转亿港元；美股财年必须取自 `REPORT_TYPE` 的 `YYYY/FY` 而非 `REPORT_DATE`。
- `infra/analysis_source.py` 用 `extract_rows` 纯函数归一，按会计年度取重述最新行，仅保留 2015 年及以后的年报；营业成本由同年度营业收入减毛利润派生；抓取失败返回空列表并记日志，不阻断主流程。
- `services/analysis.py` 在刷新时合并 `core_metrics` 的 9 项标配（core_metrics 口径优先）与 `dividend_history` 的 A 股历年股息率、分红总额，保证个股页与全站分析同源；每日定时在财报同步后刷新，启动时后台异步执行一次。

### 接口与展示层

- 新增 `api/analysis.py`：`GET /api/analysis/catalog`（q/category/status/market 筛选与覆盖统计）、`GET /api/analysis/metric/{key}`（跨公司序列与历年点）、`GET /api/analysis/company/{code}`、`POST /api/analysis/refresh`。路由快照已登记。
- `/companies` 保留个股入口并在头部加「全站财务分析 · 指标库 →」，顶部导航顺序不变。
- `/analysis` 页面提供搜索框、分类/状态 chips、候选指标卡片、指标详情（公式口径、数据源/待接入原因、跨公司排行表、按年度对齐的多公司折线图与公司筛选），沿用蓝色风景背景、深色模式与风险提示；手机端表格与图表可横向滚动。

## 后果

- 用户可从个股分析进入全站指标库，检索任意候选指标：53 项「可查看」全部具备真实数据，16 项明确标注待接入原因，避免「看起来有数据实为臆造」。
- 后端 373 passed（仍仅存既有 5 项结构棘轮回退，本次无新增）；前端 386 passed、`tsc --noEmit`、`next build` 通过，`/analysis` 路由已生成。
- 变异验证：映射换算改错、目录标签清空、前端搜索去掉大小写不敏感三处变异均被对应测试捕获。
