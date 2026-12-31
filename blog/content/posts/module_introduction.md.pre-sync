---
title: SimTier 与 GSU→ESU 序列模块解析：多模态相似度的两种用法
date: 2026-12-03
excerpt: 拆解 star_multimodal_long_seq 模型中两个长序列模块的完整设计——SimTier 把 200 维多模态相似度分数压缩成 21 维分布统计，GSU→ESU 用相似度粗筛 Top-20 行为再做目标多头注意力精读，两路互补表征共同拼入 Deep 输入。含结构图、代码行号与配置速查。
tags:
  - 推荐系统
  - 计算广告
  - 深度学习
  - 长序列建模
---

# SimTier 与 GSU→ESU 序列模块 介绍文档

> 项目：`cpl_mix_multi`（model_id: d_m_23420，模型 star_multimodal_long_seq）
> 代码：`model_train/deeprank/models/multi_scene_multimodal_long_seq.py`
> 配置：`workspace/cpl_mix_multi/conf/model.yaml`

---

## 0. 两个模块解决什么问题

模型利用一份 **200 条的用户长期行为序列**（用户 200 条历史交互，每条含行为主体、时间差、行为类型），以及一份 **200 维多模态相似度分数**（`mm_simscores_long`，候选广告与这 200 条历史的逐一相似度，由上游多模态模型离线产出）。

两个模块是这套长序列信息的两种打开方式：

| | SimTier | GSU→ESU |
|---|---|---|
| 看什么 | **面**：200 个分数的整体分布 | **点**：最相似的 20 条行为本身 |
| 回答什么 | "这个用户的长期兴趣和候选广告整体有多像、有多少条像" | "具体哪几条历史行为最能解释这次转化" |
| 输出 | 21 维统计特征 | 32 维序列表示 |
| 归宿 | 拼进 Deep 输入 | 拼进 Deep 输入（与 SimTier 并列） |

两者互补：SimTier 压缩全局信息（分布形状），GSU→ESU 精读局部信息（Top-K 行为细节）；相似度分数贯穿两者——SimTier 拿它做统计、GSU 拿它做筛选、ESU 拿它做先验。

---

## 1. SimTier 模块（相似度分档统计）

![SimTier 模块结构](/blog/images/simtier_architecture.svg)

### 1.1 一句话概括

把 200 维原始相似度分数压缩成 **21 维稳定的统计特征**，让 Deep 网络感知"用户长期兴趣与候选广告的整体相似程度"。

### 1.2 输入

- `mm_simscores_long`：dense 特征，200 维 float；
- 每个位置的值 = 候选广告与该位置历史行为的相似度，取值范围约 [-1, 1]；
- `-1`（及以下）表示该位置缺失（历史不足 200 条时补齐）。

### 1.3 处理流程（两条并行路径）

**路径 A —— 有效行为比率（1 维）**

```
valid_ratio = mean(score >= -1)
```

衡量长期序列的覆盖度：200 条全有效则为 1.0，只有 50 条历史则约 0.25。给模型一个"这份兴趣画像有多完整"的先验。

**路径 B —— 20 桶相似度直方图（20 维）**

1. **落桶**：桶边界为 `[-1, 0.05, 0.10, …, 0.95]` 共 20 个边界，每个位置按其分数落入 21 个区间之一，丢弃第 0 桶（缺失桶），对 1~20 桶计数，得到 20 维直方图；
2. **平滑**（`use_simtier_long_smooth`，当前开启）：`log(1 + count)`，压缩长尾——避免个别高分桶的数量级淹没其他桶的信号；
3. **归一化**（`use_simtier_long_norm`，当前开启）：对 20 维做 LayerNorm，让分布形状跨样本可比、训练稳定。

### 1.4 输出与去向

```
simtier = concat(valid_ratio, histogram)   # [B, 21]
```

拼接到 Deep 网络输入向量之后（`deep_inputs`），与 Deep 侧特征 embedding 一起过 DeepNorm，进入后续 MLP。

### 1.5 设计动机

- 200 维原始分数**直接拼入 Deep** 的问题：维度高（占 Deep 输入的大头）、无序（位置本身没有语义，模型难以逐位学习）、数值噪声大；
- 直方图把"兴趣分布的**形状**"显式表达出来：高相似行为多（分布右偏）意味着用户兴趣与候选强相关，分布平坦或集中低分段则意味着弱相关——这是模型很容易学到的强信号；
- 20 桶 + log + LayerNorm 的组合，让特征对行为条数不敏感（对比率信息有路径 A 补充），只保留"相对分布"这一稳定信号。

### 1.6 相关代码

- `simtier_features(simscores)`：主逻辑（267-274 行）
- `sim_bins` buffer：桶边界（200-201 行）
- `simtier_norm`：FeatureNorm(LayerNorm)（203 行）

---

## 2. GSU → ESU 序列模块（长期行为目标注意力）

![GSU→ESU 模块结构](/blog/images/gsu_esu_architecture.svg)

### 2.1 一句话概括

两级漏斗：**GSU**（General Search Unit，粗筛）从 200 条长期行为中挑出与候选最相似的 20 条；**ESU**（Exact Search Unit，精读）对这 20 条做目标多头注意力，产出 32 维序列表示。

这是 SIM（Search-based Interest Model）思想的两级检索实现：用相似度代替昂贵的全量注意力。

### 2.2 输入（三条并行序列 + 一份相似度，按位置一一对齐）

| 序列 | slot | 内容 | 作用 |
|---|---|---|---|
| 用户 ID 序列 | 982（`ads_sg_cust_uid_seq`） | 每条历史行为的主体 | 行为"是谁" |
| 时间差分桶序列 | 990（`ads_sg_timediff_seq_bucket`） | 行为距今多久（分桶 ID） | 行为"多新鲜" |
| 行为类型序列 | 991（`ads_sg_bhv_code_seq`） | 曝光 / 点击 / 转化等 | 行为"强度如何" |

均为 multi-hot 特征，各 200 长（`max_id_per_slot=200`）。相似度来自 `mm_simscores_long` 前 200 维。

**对齐是硬约束**：三条序列 + 相似度必须按原始位置一一对应，缺一条事件则四个量同步缺失，否则会把"事件的 embedding、相似度和时间差错位"（代码 277-281 行注释明确强调）。

### 2.3 GSU：相似度粗筛（`generate_topk_indices` + `selected_history`）

对每个样本：

1. **阈值过滤**：`score < 0.3`（`sim_threshold`）的位置直接剔除——低相似行为不参与后续任何计算；
2. **Top-K 选取**：在剩余位置中按分数取 Top-20（`top_k`）；分数并列时偏近期行为优先（tie-breaker 加权实现）；
3. **时间序重排**：选出的 20 个位置按原始时间顺序恢复排列，不足 20 条的尾部补空（与原 TF GSU→ESU 行为一致）；
4. **同步截取**：三条序列按**选出的同一组位置**截取（事件 embedding、时间差、行为类型同步对齐），并只对筛选后的 20 个 ID 查 embedding——不对 200 条全量查表，省下 90% 的查表开销。

### 2.4 ESU：目标多头注意力精读（`MultiHeadTargetAttention`）

标准的 Target Attention 变体，4 头（`mha_num_heads=4`），输出 32 维（`att_output_dim=32`）：

1. **Query**：目标侧 = 当前候选广告的 embedding（`att_tar_slots`，slot 2），经 Q 投影；
2. **Key / Value**：GSU 筛出的 20 条行为（三条序列 embedding 拼接，时间差拼在特征维），经 K/V 投影；
3. **注意力打分**：`softmax(Q·Kᵀ / √d)`，masked softmax（无效位置严格零权重，全空序列输出严格为零）；
4. **相似度先验融合**（`use_mm_in_fusion_att`，当前开启）：

   ```
   weight = γ₁ · softmax_weight + γ₂ · ReLU(similarity)
   weight = weight / (sum + ε)
   ```

   γ₁/γ₂ 为可学习的每头参数（初始化为 1）。直觉：softmax 是"模型学出来的相关性"，相似度是"上游多模态模型给的相关性"，两者加权融合后归一化——相当于给注意力一个外部先验，冷启动/训练早期更稳；
5. **多头合并与输出**：4 头各 8 维，输出投影到 32 维 → LayerNorm（`att_output_norm=ln`）→ 有效性门控（全空序列置零）。

### 2.5 输出与去向

```
attended = ESU(...)   # [B, 32]
```

拼接进 Deep 输入（与 SimTier 的 21 维并列）：

```
deep_inputs = concat(deep_norm(Deep侧特征 ⊕ SimTier(21维)), attended(32维))
```

之后进入 STAR 结构的 Deep MLP（`fcn: [128,128,128,32]`，PPNet 个性化门控逐层调制），最终与 Wide/FM/辅助特征融合出分。

### 2.6 设计动机

- **为什么不直接对 200 条做注意力**：计算量（200×d 的 QK 矩阵每样本）和噪声（大量无关行为稀释注意力）都不划算；
- **为什么两级**：GSU 用便宜的相似度比较（向量化 topk）把范围缩到 20 条"和候选强相关"的历史，ESU 只需对 20×d 做注意力——检索式兴趣建模，用近似检索换精确建模；
- **为什么融合相似度先验**：纯学出来的注意力需要大量样本才能对齐"相似"的语义，γ₂ 通路直接注入上游多模态模型的判断，等于免费拿到了一个预训练信号。

### 2.7 相关代码

- `generate_topk_indices(simscores)`：GSU 筛选（259-265 行）
- `selected_history(sparse_ids, idx0, simscores)`：Top-K 同步截取与查表（276-304 行）
- `MultiHeadTargetAttention`：ESU 注意力（57-89 行）
- forward 中的调用：338-347 行

---

## 3. 两模块在整体模型中的位置

```
                        ┌──> Wide（线性记忆）──────────────┐
200 特征槽位 ──Embedding──┼──> FM（二阶交叉）────────────────┤
                        │                                   ├──> 融合 → Sigmoid → p
                        └──> Deep 输入 ⊕ SimTier(21) ⊕ ESU(32) ──> STAR MLP（PPNet 门控）─┘
                                                ↑
mm_simscores_long ──┬──> SimTier（统计 21 维）──┘
                    └──> GSU(200→20) → ESU(目标注意力 32 维) ──┘
                              ↑
三条行为序列（用户ID/时间差/行为类型，各 200 长）
```

（整体结构详图见模块源文档 `module_diagrams.html`）

## 4. 配置速查（model.yaml）

| 配置 | 当前值 | 作用 |
|---|---|---|
| `use_simtier_long_smooth` | true | 直方图 log(1+x) 平滑 |
| `use_simtier_long_norm` | true | 直方图 LayerNorm |
| `top_k` | 20 | GSU 保留的行为条数 |
| `sim_threshold` | 0.3 | GSU 相似度阈值 |
| `mha_num_heads` | 4 | ESU 注意力头数 |
| `att_output_dim` | 32 | ESU 输出维度 |
| `att_output_norm` | ln | ESU 输出归一化 |
| `use_mm_in_fusion_att` | true | 注意力与相似度先验融合（γ₁/γ₂） |
| `use_timediff` | true | 时间差序列参与 ESU |
| `att_seq_slots` | 982/990/991 | 三条序列的 slot |
| `att_tar_slots` | 2（候选广告） | 注意力目标 |

## 5. 维度与开销小结

| 环节 | 输入 | 输出 | 备注 |
|---|---|---|---|
| SimTier | [B, 200] 分数 | [B, 21] | 纯统计，无可学参数（LayerNorm 除外） |
| GSU | [B, 200] 分数 + 序列索引 | [B, 3, 20] ID | 向量化 topk，无参数 |
| ESU | [B, 20, 3×emb] 行为 + [B, emb] 目标 | [B, 32] | Q/K/V/O 四个投影 + γ₁γ₂ |
| Embedding 查表 | 20×3 条/样本 | — | 比 200×3 全量查表省 90% |
