# ADR 0004：重构中发现但**未修复**的缺陷（保持行为一致）

- 状态：已记录，待单独修复
- 日期：2026-12-10

## 原则

重构的目标是「行为不变的结构位移」。过程中发现的业务缺陷**不在重构提交里顺手修**，
原因有二：

1. 混在一起后，出问题无法判断来自结构改动还是逻辑改动；
2. 缺陷往往需要产品口径决策（改完之后数字会变），必须让人确认。

因此统一记录在此，修复时按「先写复现测试 → 再改 → 单独提交」的流程走。

## 缺陷 1：YTD 对比里港美股市值未折算为人民币

- 位置：`app/services/valuation.py::_compute_ytd`
- 现象：

```python
rates = get_exchange_rates()          # 键是币种：{'USD': 7.2, 'HKD': 0.92, 'CNY': 1.0}
rate = rates.get(position.market, 1.0)  # 用的是市场名：'美股' / '港股' / 'A股'
```

`'美股'`、`'港股'` 不在 `rates` 的键里，因此**恒取 1.0**，
即美股/港股持仓的市值未经汇率折算就进入了加权计算。

- 影响：`portfolio_ytd`（加权年化收益率）的权重分配偏向港美股持仓；
  但注意这是**加权平均**，权重被统一缩放时比例不变——
  只有在同时持有 A 股与港美股时权重才会失真，纯单市场持仓不受影响。
  这正是「数值看起来对、但口径不对」的典型，难以靠肉眼发现。
- 对照：`PortfolioService.summary()` 里的实现是正确的（市场名 → 币种映射后再取汇率），
  两处口径不一致本身也是缺陷。
- 修复方式（建议）：抽一个 `market_to_currency()` 到 `domain/securities.py`，
  两处统一使用；补一条「A 股 + 美股各一笔，断言加权收益率按人民币市值加权」的测试。
- 为什么不现在修：修复会改变 `portfolio_ytd` 的返回值，属于**用户可见的数值变化**，
  需要确认后再改。

## 缺陷 2：`_index_base` 的「校准失败」分支会覆盖内置基准

- 位置：`app/services/valuation.py::_index_base`
- 现象：内置表给出年初基准后，若东财 K 线恰好返回了**不完整**数据，
  `klines[-1]['close']` 会覆盖内置值。原实现即如此，本次未改。
- 影响：极端情况下年初基准错一天，YTD 偏差被放大。
- 修复方式：只在 `klines` 覆盖到上年 12 月最后一个交易日时才采信。

## 缺陷 3：一条缺 `REPORT_DATE` 的记录会让整家公司质量指标丢失

- 位置：`app/infra/fundamentals.py::_fetch_a_share`
- 现象：

```python
for row in rows:
    if row.get("REPORT_TYPE") != "年报":
        continue
    year = int((row.get("REPORT_DATE") or "")[:4])   # 空串 -> ValueError
```

同一个文件里的 `_is_annual` 有 `len(date) < 4` 保护，这里没有，两处写法不一致。

- 影响：`ValueError` 会冒出整个函数，被上层 `sync_company_data` 吞掉。
  结果是**这家公司的全部年度质量指标消失**，包括本来完全正常的那些年份，
  而页面只表现为「没有数据」，不会报错。
- 已复现：喂入 `[正常年报, {"REPORT_DATE": None}]`，确认抛
  `ValueError: invalid literal for int() with base 10: ''`。
- 修复方式：补 `if len(date) < 4: continue`，与 `_is_annual` 对齐。
- 为什么不现在修：修复会把「整家公司无数据」变成「跳过坏行、保留好行」，
  属于用户可见的数据完整度变化，需确认后再改。

## 缺陷 4：港股同财年多份年报时，后到者覆盖先到者

- 位置：`app/infra/financials.py::_get_hk_data`
- 现象：

```python
if date_type == "001" or "年报" in report_type:
    annual_rows[year] = row        # 直接覆盖，不比较 REPORT_DATE
```

- 对照：同文件 `_build_annual_cashflow` 用的是
  `if entry is None or report_date > entry["date"]`，是正确的取最新写法。
  同一个模块里两种口径并存。
- 影响：东财接口按 `sortTypes=-1`（日期降序）返回，即**新的在前**。
  后到者覆盖 → 旧记录（重述前）覆盖新记录（重述后）。
  港股年报重述并不罕见，一旦发生，营业收入/毛利/净利会取到重述前的旧值。
  A 股路径有日期比较保护，不受影响。
- 修复方式：与 `_build_annual_cashflow` 统一，比较 `REPORT_DATE` 取最新。
- 为什么不现在修：会改变港股财报数字。

## 缺陷 5：`total` 缺失时把已取到的整页数据丢掉

- 位置：`app/infra/screener_source.py::fetch_all_years`
- 现象：

```python
_, _, items, total = future.result()
if items and total > 0:          # total 为 0 时，即使 items 有 500 条也走 else
    ...
else:
    year_page_info[year] = ([], [])   # 数据被丢弃
```

- 影响：若上游未返回 `count` 字段（`fetch_page` 里 `result.get("count", 0) or 0`
  会退化成 0），该年份抓到的 500 条数据被整体丢弃，筛选结果为空，
  且日志只说「无数据」，看不出是「拿不到总数」而不是「真的没有公司」。
- 修复方式：`total` 未知时至少先保留第 1 页的 `items`。
- 为什么不现在修：会改变筛选结果的完整性，且需先确认上游 `count` 的缺失频率。

## 现状

前两处已在代码注释中标注，且**不写「锁定错误行为」的测试**——
避免把缺陷固化成契约。修复时直接补正确行为的测试。

缺陷 3-5 由「W1/W2 补 infra 解析测试」过程中发现，同样**未修复、未写通过断言**。
其中缺陷 3 已在 `tests/test_fundamentals_parsing.py` 的文件头注明覆盖盲区，
避免后来者误以为该分支已被保护。
