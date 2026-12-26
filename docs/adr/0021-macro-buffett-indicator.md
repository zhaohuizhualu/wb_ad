# ADR 0021：宏观分析（美国 / 中国 / 全球巴菲特指数）

- 状态：已接受
- 日期：2026-12-26
- 署名：workbuddy

## 背景

用户希望在个股分析之后新增「宏观分析」：以巴菲特指数（股市总市值 ÷ GDP）为主线，分别展示美国、中国、全球三个市场有记录以来的历年总市值、GDP 与二者比例，每个市场一张图；同时调整顶部导航顺序为「个股分析 → 宏观分析 → 金融资讯 → 股票筛选 → 我的资产 → 我的博客」。

## 决策

### 数据口径与来源

- 统一采用世界银行开放数据（World Bank Open Data）的现价美元年度指标：
  - 总市值 `CM.MKT.LCAP.CD`（Market capitalization of listed domestic companies, current US$）
  - GDP `NY.GDP.MKTP.CD`（GDP, current US$）
  - 巴菲特指数 = 总市值 ÷ GDP × 100%，由后端领域层计算，保证两列与比值始终自洽；分母缺失记 `null` 而不当 0。
- 三个市场：`US`（美国，USA）、`CN`（中国，CHN）、`WLD`（全球，WLD），顺序固定。统一币种与来源避免混用本币、汇率与不同统计口径产生不可比断点。
- 有记录以来的覆盖范围：美国 / 全球 1975–2025（各 51 年），中国 2003–2025（23 年，该口径最早有值年份）。源数据更新日 2026-12-16。
- 随代码发布静态快照 `backend/app/data/buffett_indicator.json`，首次请求自动载入 `macro_market_cap` 表，服务器离线也能展示；`POST /api/macro/buffett/refresh` 从世界银行在线抓取并整体替换，失败时抛错并保留旧数据。

### 分层与接口

- `domain/macro.py`：市场目录、种子读取、`ratio_pct` / `build_series` / `build_response` 纯函数，零 I/O。
- `infra/worldbank.py`：世界银行 API 抓取与响应解析防腐层，只保留市值与 GDP 均齐全的年度点。
- `models/models.py`：`MacroMarketCap` 表，`UniqueConstraint("market", "year")`；由 `create_all` 建表，不涉及既有 6 张历史表的等价契约，故新增表无需追加迁移版本。
- `repositories/macro.py`、`services/macro.py`、`api/macro.py`：`GET /api/macro/buffett`、`POST /api/macro/buffett/refresh`。路由快照 `test_api_surface.py` 已显式登记。

### 展示层

- `lib/capital-home.ts` 的 `HOME_SECTIONS` 改为 6 项并按新顺序排列，全局 `TopNav` 自动同步（注释由「五大板块」改为「六大板块」）。
- 新增 `/macro` 页面与 `components/macro/BuffettChart.tsx`：每个市场一张组合图，双 Y 轴（左：市值与 GDP 柱状，万亿现价美元；右：市值/GDP 折线，百分比），100% 参照虚线，复用 `ZoomableChart` 支持框选缩放；上方展示最新年份的市值、GDP、比值与估值区间标签，下方标注年度范围与口径。
- 估值区间沿用经典阈值（<75% 显著低估、75–90% 偏低、90–115% 合理、115–135% 偏高、>135% 显著高估），只作历史参照，配色避开涨跌红绿语义并以蓝色系为主，与资本官网视觉及深色模式一致。
- 页面沿用 `.site-page` 透明底，透出全站蓝色自然风景背景；附世界银行来源说明与不构成投资建议的风险提示。

## 后果

- 用户得到独立的宏观分析入口，三个市场横向可比、纵向可追溯到具体年度数据；数据来源与口径在页面与领域层同时注明。
- 后端测试 358 passed（仅存在既有的 5 项结构棘轮回退，本次无新增回退）；前端 371 passed、`tsc --noEmit`、`next build` 通过，`/macro` 路由已生成。
- 变异验证：导航顺序对调、移除美国市场、估值阈值放宽三处变异均被对应测试捕获。
