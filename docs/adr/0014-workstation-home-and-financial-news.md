# ADR 0014：金融财务工作站首页与金融资讯模块

- 状态：已接受
- 日期：2026-12-26
- 署名：workbuddy

## 背景

原主页只是「公司 logo 网格」，导航为「公司列表 / 我的资产 / 筛选股票 / 我的博客」。用户希望把主页升级为「金融财务工作站」，包含：具体公司财务数据、我的个人资产、我的博客，以及一个可监控指定人物/播客频道最新动态的「金融资讯」模块，且来源需可在页面上按名字/关键词自行配置。

经与用户确认的口径：
1. 首页**不显示任何个人资产信息**（含顶部 KPI 条与资产卡片），资产仍保留在顶栏导航 `/portfolio` 入口；
2. 首页只做「总览 + 跳转」，各功能 CRUD 留在独立页面；
3. 资讯引擎采用「RSS/播客订阅 + Serper（Google 结果）全网搜索」双引擎，来源在 `/news` 页可视化配置；
4. 初始来源清单由用户稍后提供，Serper key 存服务器环境变量。

## 决策

### 首页布局

- 顶栏品牌改「金融财务工作站」，导航加入「金融资讯」；`metadata.title` 同步。
- 首页三模块：① 公司财务数据（左 7 列，复用 logo 网格与添加公司弹窗，弹窗抽为 `AddCompanyModal`）；② 金融资讯（右 5 列，类型 chip + 时间线）；③ 我的博客（底部整行，最新 3 篇）。
- 首页只发只读聚合请求，`Promise.all` 并行加载公司/资讯/博客；资讯与博客接口失败时降级为空，不影响公司区。

### 金融资讯双引擎

- 新表 `news_sources`（name、kind、rss_url、enabled、last_fetched_at）与 `news_items`（source_id、title、url、summary、published_at、dedupe_key 唯一），由 `create_all` 建表，符合 ADR 0007 边界。
- 分层：`domain/news.py` 纯函数（归一化、去重、排序、日期归一化）→ `infra/news_sources.py`（RSS/Atom XML 解析 + Serper HTTP）→ `repositories/news.py` → `services/news.py` → `api/news.py`；`tasks/scheduler.py` 每 2 小时刷新。
- 抓取口径：RSS 地址存在则优先拉 RSS/Atom，再用 `source.name` 作关键词调 Serper 补全网结果；两路合并后按 `dedupe_key = sha1(去 query/fragment 的 URL，缺省回退标题)` 去重，按发布时间倒序入库，重复刷新不产生新行。
- 容错：单源/单引擎失败只记日志并返回空，不中断整批；`SERPER_API_KEY` 缺失时搜索降级跳过，RSS 与其他功能不受影响。
- 时间统一归一化为 UTC 的 `YYYY-MM-DD HH:MM:SS` 字符串，前端按 UTC 解析展示相对时间。

### 来源配置交互

- `/news` 页「添加监控来源」表单：唯一必填为「名称/关键词」+ 类型（人物 / 播客频道 / 财经媒体 / 话题关键词），RSS 地址为可选高级项；用户不需要寻找或复制 feed 地址即可添加。
- 已配置来源支持启停与删除（删除同时清理该来源资讯）；「立即刷新」手动触发抓取；资讯流可按类型筛选。

### 博客摘要接口

- `GET /api/blog-posts?limit=3` 读取 `blog/content/posts/*.md` 的 frontmatter（仅顶层文件，不含 `ai-news` 子目录），按日期倒序返回；不引入 YAML 依赖，路径可注入便于测试。

## 后果

- 首页与各子页面职责清晰，个人资产从首页彻底移除但访问路径不变。
- 资讯来源的覆盖度取决于公开 feed 与 Serper 检索质量；X/微博/公众号等封闭平台仍无稳定无人值守抓取能力，用户可通过关键词间接监控其全网提及。
- Serper 免费档约 2500 次/月，按来源数 × 每 2 小时一次的频率需关注配额；后续可为来源增加抓取频率字段或按需降低频率。
