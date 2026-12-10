# ADR 0001：引入 domain / services 分层，消除 API 互引与重复代码

- 状态：已采纳（阶段 1-4 已完成，阶段 5 见 ADR 0005）
- 日期：2026-12-10

## 背景

后端 `financial-dashboard/backend` 存在若干违反分层原则的问题：

1. **API 模块互相依赖**：`api/valuation.py` 反向 `import api/portfolio.py` 的私有函数
   （`_get_exchange_rates`、`_auto_complete_code`），形成横向耦合，任何一方改动都可能波及对方。
2. **重复代码**：`_auto_complete_code`、`_detect_market` 在 `portfolio.py` 与 `companies.py`
   各写一份；`_get_secid` 在 `portfolio.py` 与 `valuation.py` 各写一份。
3. **上帝模块**：`api/valuation.py` 约 1144 行，混合了「外部行情抓取 + 领域计算 + 路由 + SQL 直查」。
4. **控制器越层**：12 处裸 `SessionLocal()`，API 层直接操作基础设施。

## 决定

引入两个新层，确立单向依赖方向：

```
api (路由/控制器)  ──►  services (用例/外部服务)  ──►  domain (纯业务规则)
       │
       └──────────────────────────────────────────►  domain
```

- **domain/**：纯函数与业务规则，零外部依赖（不 import fastapi/sqlalchemy/requests）。
  首个模块 `domain/securities.py` 收敛证券代码规则（normalize_code / detect_market /
  detect_currency / to_secid / to_tencent_symbol）。
- **services/**：用例与外部系统适配。首个模块 `services/fx.py` 收敛汇率获取与换算。
- **api/**：只保留路由编排，通过 `from app.domain... / app.services...` 单向依赖下层。
  旧的私有函数名保留为薄别名，保证内部调用点零改动、行为不变。

## 分阶段计划（每阶段独立提交、独立验证）

| 阶段 | 内容 | 状态 |
|------|------|------|
| 1 | 建 domain/securities + services/fx，消除 API 互引与重复 | 已完成 |
| 2 | 拆分 valuation.py：抓取下沉 infra、聚合下沉 service | 已完成（1105 → 34 行，见 ADR 0002） |
| 3 | 消除 tasks → api 反向依赖 | 已完成（scheduler 215 → 61 行，只做任务注册） |
| 4 | API 层统一 `Depends(get_db)`，消除裸 `SessionLocal()` | 已完成（后端已无裸会话） |
| 5 | 持久化统一到 ORM + repositories | 已完成（见 ADR 0003） |
| 6 | 前端巨头组件（portfolio/page.tsx 1311 行）拆分 | 待办（本轮范围外，需先补前端可验证手段） |

## 后果

- 正面：依赖方向明确；纯函数可单测（`tests/test_securities.py`、`tests/test_fx.py`）；
  重复逻辑单一来源；后续拆分 valuation 有安全网。
- 负面/债务：`infra/financials.py` 的三套市场适配器已于 R5 拆出
  （a_share / hk / us 三个模块）；最高圈复杂度 28 移至
  `financials_a_share.py::fetch_a_share`，已有 51 条固定报文测试守着。
- 验证方式：每阶段 `pytest` 全绿 + `import main` 路由数不变（当前 39）。

## 测试

- `tests/test_securities.py`：30 条参数化用例锁证券代码规则。
- `tests/test_fx.py`：汇率换算与失败回退（monkeypatch 隔离网络）。
- 运行：`cd financial-dashboard/backend && pytest`（见 pytest.ini）。
