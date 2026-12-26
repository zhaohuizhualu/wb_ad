# ADR 0020：全站自然风景高清背景（蓝色遮罩）

- 状态：已接受
- 日期：2026-12-26
- 署名：workbuddy

## 背景

用户希望整个网页以一张自然风景高清图片作为背景，延续其蓝色偏好，并保证金融数据页面的文字仍然清晰易读。此前 ADR 0019 的首页是蓝色渐变底、其他页面根容器为不透明 `bg-gray-50`，会盖住 body 背景。

## 决策

### 图片来源与本地化

- 选用 Unsplash 上一张蓝色群山与蓝天的横幅高清照（`photo-1464822759023-fed622ff2c3b`，1920×1280，Unsplash License 允许免费商用），画面大气稳重、无人物或建筑干扰、中央开阔，契合资本管理站定位与蓝色偏好。
- 下载后以 progressive JPEG（quality 82，约 527 KB）存到 `frontend/public/backgrounds/landscape.jpg`，随项目一起部署；不依赖外部图床，避免外链失效、跨域或国内加载缓慢。

### 全站背景与可读性

- `body` 设置固定背景：`linear-gradient(rgb(var(--site-overlay)), rgb(var(--site-overlay))), url('/backgrounds/landscape.jpg')`，`background-size: cover`、`background-position: center top`、`background-attachment: fixed`、`background-repeat: no-repeat`。
- 新增 `--site-overlay` token：浅色为 `239 246 255 / 0.50`（淡蓝半透明），深色为 `11 18 38 / 0.72`（深蓝半透明）。沿用 ADR 0019「色值集中在 `:root` / `.dark` 两个定义块」的约定，深浅两套自动切换；`theme-tokens.test.ts` 的结构断言继续通过。
- 首页 `.capital-page` 的蓝色渐变改为半透明（alpha 0.35→0.18），让风景隐约透出同时保留蓝色层次；Hero 与内容卡片维持实色，保证文字对比度。
- 各业务页面根 `<main>` 由 `bg-gray-50` 改为 `.site-page`（透明底），让背景透出；内部卡片、表头、提示框仍使用各自实色底，不影响可读性。

## 后果

- 全站（首页与所有子页面）统一呈现蓝色群山风景背景，深浅模式均有对应遮罩兜底，手机端固定背景随滚动保持稳定。
- 图片本地化后无外部依赖；后续换图只需替换 `public/backgrounds/landscape.jpg`，遮罩与布局无需改动。
- 验证：新增 `tests/site-background.test.ts`（本地高清 JPEG、CSS 固定背景与遮罩、深浅两套 token、各页面根透明化），前端全量 360 passed、`tsc --noEmit`、`next build` 通过；3 处变异（图片路径失效、深色遮罩缺失、页面根恢复不透明底）均被测试捕获。
