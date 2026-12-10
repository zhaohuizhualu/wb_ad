# 前端可验证性基线

> 建立于 R6。目的是让后续前端拆分（R7/R8）有可验证手段，而不是靠肉眼。

## 命令

```bash
pnpm test        # vitest run，纯函数单测
pnpm typecheck   # tsc --noEmit，全量类型检查
pnpm build       # next build，生产构建
```

三者都通过，才算改完。顺序建议：`test` → `typecheck` → `build`。

## 现状（R6 建立时）

| 项 | 状态 |
|----|------|
| 测试框架 | Vitest 1.6.0 |
| 类型检查 | `tsc --noEmit` 通过（`strict: false`） |
| 用例数 | 28 |
| 覆盖范围 | `lib/format.ts`、`lib/money.ts` |
| 变异验证 | 9 个变异点全部捕获 |

## 为什么先测纯函数

前端的巨石组件（`portfolio/page.tsx` 1231 行）无法一次性拆分：
没有测试，任何改动都只能靠「看起来没坏」。而格式化与货币换算是
**所有展示数字的必经之路**——先把它锁死，拆分组件时才能判断
「数字还是原来那个数字」。

## 写测试的约定

1. **只测纯函数，不测渲染**。当前没有 jsdom 环境，也不建议为拆分而引入：
   组件拆分的正确性靠 `tsc` + `build` + 纯函数测试三者组合来保证。
2. **测边界，不测实现**。例如 `formatBigMoney` 测的是「9.99e11 是亿级、
   1e12 才是万亿级」这种进位边界，而不是断言内部用了 `toFixed`。
3. **每个新测试文件都要做一次变异验证**。故意改坏被测逻辑，确认测试变红；
   全绿但打得进变异点的测试等于没有测试。

## 已知缺口

- `app/portfolio/page.tsx` 里有一批**未导出**的本地函数
  （`formatNumber` / `calcMarketValue` / `getMarketRate` 等），
  与 `lib/format.ts` 重复实现。R7 拆分时应统一到 `lib/`，并补测试。
- 无组件级渲染测试。若将来出现「渲染逻辑本身出错」的缺陷，
  再考虑引入 `@testing-library/react` + jsdom，而不是提前引入。
- `strict: false`。开启严格模式会产生大量类型错误，属于独立工作项，
  不在拆分轮次里顺手改。
