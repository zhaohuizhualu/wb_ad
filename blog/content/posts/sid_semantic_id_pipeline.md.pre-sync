---
title: 从 Item Embedding 到广告预估：SID 语义 ID 三级链路全解析
date: 2026-12-03
excerpt: 完整拆解一条"内容理解注入精排"的三级链路——rq_vae 把 512 维 item embedding 残差量化成层级语义 ID（SID）、seq2seq 用用户五年行为序列自回归预测下一个 SID、cpl_mix 把 SID 特征接入 CPL 转化模型做最终 AUC 裁决。一轮一变量的版本演进、四维 SID 质量评估框架、噪声底先行的方法论，以及"上游质量好、下游判持平"的完整复盘。
tags:
  - 推荐系统
  - 计算广告
  - 语义ID
  - 深度学习
---

## 为什么写这篇文章

推荐/广告系统里，item ID 是无语义的裸标识。2026 年我们完整跑通了一条"语义 ID（Semantic ID, SID）"链路：先把每个广告创意压缩成**有语义层级的离散编码**，再把"用户下一个会点什么"变成**序列生成问题**，最后把 SID 特征注入**CPL 精排转化模型**做效果裁决。

链路分三级，三个项目各司其职：

```text
rq_vae ──── SID 码本落表 ────→ seq2seq ──── next_sid_list ────→ cpl_mix
item emb 512 维 → 量化         用户历史点击 SID 序列             CPL 转化预估模型
                               → 预测下一个 SID (top-K)          接入 SID 特征做 AUC 评估
    语义编码层                     生成式预测层                      效果验证层
```

这件事的动机有三个：把"下一个兴趣"从百万 item 分类问题变成可建模的序列生成问题；让内容理解能力（item embedding）以极低成本注入精排模型；为新创意冷启动提供语义侧信号。数据物理载体是同一张 hive 表 `cpl_upfans_tsid_dssm_tb`，三个项目通过 hdfs 分区路径 `viewfs://c9/user_ext/ads_mvp/model/zoo/model_id=d_m_22028/{version}/{date}` 衔接。

本文基于三个项目工作区的一手配置与实验报告整理，先交代结论：**上游两级质量均为历史最好，但下游最终裁决是"持平"**——这个反差本身，就是本文最有价值的内容。

---

## 一、rq_vae：把 512 维 embedding 压成层级语义 ID

### 1.1 模型与任务

- **模型**：RQ-VAE（Residual Quantized VAE），TF1.x + tf.estimator，分布式 PS-worker 架构（ps_num=10、worker 上限 80、batch_size 1024）；
- **输入**：item embedding 512 维（hive 表 `tsid_emb_long_seq_yuanfei3` 存量 union `ad_gen_model_feature_huizhu1` 每日增量——后者由 kafka `back_kafka_mm_512_emb_info` 每日落表），约 570 万 distinct embedding；
- **输出**：每个 item 一条 SID = 4 层 codebook 索引序列，每层取值 [0, 255]，逐日落 hive 表 `cpl_upfans_tsid_dssm_tb`（分区 `dt=${date}_${version}`；v4g 起 SID 行附带 embedding 字符串，免二次 join）。

![RQ-VAE 模型结构](/blog/images/rq_vae_architecture.svg)

核心思想是残差量化逐层逼近原始向量——第 1 层量化原向量，第 2 层量化第 1 层的残差，依此类推。浅层编码粗粒度语义（类目级），深层编码细粒度差异（同簇内的区分）。损失函数四项：

```text
L = recon MSE + 0.25 × codebook loss + 0.01 × commitment/residual loss
    + 0.1 × diversity loss（EMA 检测死码并拉向随机 encoder 输出）
```

一个反直觉的实测结论：**optimizer 必须用 Adagrad，Adam 会导致码本崩溃**。

### 1.2 关键配置（v4g 定稿版）

```yaml
model_name: rq_vae_v4
codebook_size: 256          # 每层 256 个码字
codebook_embedding_dim: 64  # 码本向量维度
num_quantizers: 4           # 4 层量化（v4b 从 3 层加到 4 层）
encoder_hidden_units: [512, 64]
decoder_hidden_units: [64, 512]
loss_codebook: 0.25
loss_residual: 0.01
loss_diversity: 0.1         # diversity loss（EMA），治理死码
codebook_init_method: kmeans
vector_merge_method: sum
normalize_layers: [0, 1]    # 分层归一化：仅 L0/L1 用余弦选码（v4e 定稿）
optimizer: Adagrad lr=0.02
```

### 1.2.1 模型架构详解（源码级）

代码：`model_train/deeprank/models/rq_vae.py`（注册名 `rq_vae`，TF1.x，`VectorQuantizer` + `RQVAE` 两个类）。整体数据流：

```text
item embedding 512 维 (dense_feat)
        │
        ▼
┌──────────────────────┐
│ Encoder (DNN)        │  [512, 64]：512 → 64，把输入压到码本维度
└──────────────────────┘
        │ encoder_output [B, 64]
        ▼ residual（初始残差 = encoder 输出）
┌─────────────────────────────────────────────────────┐
│ 残差量化循环 × 4 层（residual_quantizer_0 … 3）         │
│                                                     │
│  ┌───────────────────────────────────────────┐      │
│  │ VectorQuantizer（每层一个独立 codebook）    │      │
│  │                                           │      │
│  │  ① 算距离 [B,64]×[K,64] → [B,K] 欧氏距离  │      │
│  │  ② argmin → semantic_id [B]              │      │
│  │  ③ gather → quantized [B,64]             │      │
│  │  ④ STE: quantized_st = x + sg(q - x)     │      │
│  └───────────────────────────────────────────┘      │
│        │                                           │
│  residual ← residual − quantized_raw               │
│  （下一层继续量化这个残差）                            │
└─────────────────────────────────────────────────────┘
        │
        ├──→ semantic_ids [B, 4]（每层一个 [0,255] 索引 = SID）
        │
        └──→ quantized_concat [B, 4×64]
                │
                ▼
        ┌──────────────────────┐
        │ Decoder (DNN)        │  [64, 512]：256 → 512，重构原 embedding
        └──────────────────────┘
                │
                ▼
        reconstruction loss = MSE(dense_feat, decoder_output)
```

#### Encoder / Decoder：一对对称的瓶颈

`DNN([512, 64])` 把 512 维 embedding 压到 64 维（= `codebook_embedding_dim`），`DNN([64, 512])` 再从量化向量的拼接（4×64=256 维）还原回 512 维。瓶颈卡在 64 维——这是「量化发生在低维空间」的关键设计：码本查找的复杂度 O(B×K×64) 远小于直接在 512 维上量化，且 64 维已足够承载语义（v4 全系列重构 cosine 稳定在 0.552 的容量天花板正是这个瓶颈决定的）。

#### VectorQuantizer：单层量化器的六个步骤（call 方法，117-203 行）

每层量化器持有**独立的** codebook `[256, 64]`，前向传播：

1. **kmeans 冷启动**（`codebook_init_method=kmeans` 时，仅训练第一步）：从首个 batch 随机采 256 个 encoder 输出直接赋值给 codebook（`cb_initialized` 标记保证只执行一次）——码字从数据分布出发，而不是随机噪声，避免了训练早期大量码字无人认领；
2. **距离计算**：`[B,1,64]` 与 `[1,K,64]` 广播相减得到 `[B,K]` 欧氏距离矩阵（展开式 `‖x‖²+‖q‖²−2x·q` 的直接实现）；
3. **最近邻分配**：`argmin` 得到每个样本的 `semantic_id [B]`——这就是 SID 在这一层的取值；
4. **量化**：`gather` 取出对应码字 `quantized [B,64]`；
5. **直通估计（STE）**：`quantized_st = input + stop_gradient(quantized − input)`——前向时值等于量化结果、反向时梯度直通到 encoder，解决 argmin 不可导的问题（`use_quantized_vectors_st` 开关，默认开）；
6. **损失计算**（见下）。

#### 残差量化：为什么 4 层、每层在补什么

主循环（`forward` 245-275 行）维护一个 `residual` 变量：初始为 encoder 输出，每层量化后 `residual -= quantized_raw`，交给下一层。效果是：

- **L0** 量化原向量的主体 → 码字承担「粗粒度语义」（类目级聚类）；
- **L1** 量化 L0 没吃掉的残差 → 「次级语义」（同大类内的细分）；
- **L2/L3** 逐层逼近剩余细节 → 同簇内 item 的区分度来源。

这就是 SID「层级语义」的机制本质：**浅层码字是粗分类，深层码字是细修正**。评估指标 `layer_N_residual_reduction_ratio`（残差衰减率，见 metrics）直接量化了每层「吃掉多少残差」。

#### 损失函数：四项之和与各自的梯度去向（losses 组装，290-301 行）

```python
losses = MSE(dense_feat, decoder_output)                # ① 重构损失
       + 0.25 × Σ_l ‖sg(x_l) − q_l‖²                    # ② codebook loss：拉码字向数据
       + 0.01 × Σ_l ‖sg(q_l) − x_l‖²                    # ③ commitment loss：拉 encoder 输出向码字
       + 0.1  × Σ_l diversity_loss_l                    # ④ 死码复活（仅训练态）
```

逐项拆开（`x_l` 是第 l 层量化器的输入=残差，`q_l` 是选中的码字）：

| 项 | 公式 | 梯度流向谁 | 作用 |
|---|---|---|---|
| ① 重构 | `MSE(x, decoder(q))` | Encoder + Decoder | 端到端语义保真的总目标 |
| ② codebook | `‖sg(x_l) − q_l‖²` | **只更新 codebook** | 码字搬到数据密集区 |
| ③ commitment | `‖sg(q_l) − x_l‖²` | **只更新 Encoder** | encoder 输出贴住码字，不乱漂 |
| ④ diversity | 见下文 | **只更新 codebook**（死码部分） | 复活无人认领的码字 |

**② 和 ③ 是同一个欧氏距离的两种切法**，靠 `stop_gradient`（下文简称 sg）决定各自"动谁"：

- ② 中 `sg(x_l)` 冻结数据端，损失对 `q_l`（即 codebook）有梯度——**码字追数据**；
- ③ 中 `sg(q_l)` 冻结码字端，损失对 `x_l`（回传到 encoder）有梯度——**数据追码字**。

权重 0.25 vs 0.01 的**不对称是刻意设计**：让码本主动向数据分布移动（快、大步），encoder 只做轻微贴靠（慢、小步）。如果反过来（③ 大 ② 小），encoder 输出会被强行拽向一组位置不佳的码字，量化误差的天花板就被初始码本锁死。

#### 梯度回传：三处 stop_gradient 决定的一切

RQ-VAE 训练的核心难点：**argmin 选码这个过程不可导**（选出的是离散索引，没有梯度）。源码用三处 `stop_gradient` 精确切出三条梯度通路：

**通路 A：直通估计（STE）——重构损失如何"穿过"量化层**

```python
# 步骤5（156 行）
quantized_vectors_st = inputs + tf.stop_gradient(quantized_vectors - inputs)
```

数学上 `inputs + (q − inputs) = q`，前向传播的值就是量化结果 q；但反向传播时第二项被 sg 截断，梯度变成：

```text
∂quantized_st/∂inputs = 1 − 0 = 1   （梯度原样直通给 encoder）
```

于是 ① 重构损失的梯度路径是：`Decoder ← ① ← quantized_st ←（直通）← encoder_output ← Encoder`，**仿佛量化层不存在**。这是 VQ-VAE 论文的标准技巧，让连续网络（encoder/decoder）绕过离散瓶颈正常训练。

**通路 B/C：②/③ 的互补梯度**（见上表）——STE 只服务重构损失；量化自身的对齐则由 ②/③ 各自的 sg 组合显式提供，两条通路分别更新 codebook 和 encoder。

**完整的梯度流向图**：

```text
                        ① 重构 MSE
                            ▲
              ┌─────────────┴──────────────┐
              │ (经 STE 直通)               │ (正常链式求导)
              ▼                            ▼
        encoder_output ──Encoder── item_emb    decoder_output ──Decoder── quantized_concat
              │                                              ▲
              │ ③ sg(q):数据追码字                            │
              │ (梯度回 encoder)                              │
              ▼                                              │
        ┌──────────────┐   ② sg(x):码字追数据   ┌─────────────┴──┐
        │  残差量化层 l  │ ───(梯度更新 codebook)──▶│  codebook [K,64] │
        └──────────────┘                         └────────────────┘
                            ④ diversity: 死码拉向随机样本 (只动 codebook)
```

三个要点：**encoder 从 ①（经 STE）和 ③ 两条路收到梯度**；**codebook 从 ② 和 ④ 收到梯度**（不经 STE——STE 中 `q − inputs` 被 sg，codebook 在 ① 里拿不到梯度，这正是需要 ② 的原因）；**decoder 只从 ① 收梯度**。argmin 本身永远不参与求导——它只是一个"前向选路、反向透明"的开关。

#### 码本坍缩：现象、成因与四道防线

**坍缩现象**：codebook 256 个码字，实际使用的只有十几个（`codebook_usage_rate` 从 90%+ 跌到 <10%）——大量 item 挤进少数簇，SID 失去区分度，下游语义检索直接失效。v5a 扩容实验的实测：encoder 扩容后 L0 使用率 83%→19%，就是典型坍缩。

**成因链**：初始码字位置不佳 → 部分 codebook 在训练早期从未被 argmin 选中 → ② 的梯度只作用于**被选中的码字**（`gather` 出来的那些）→ 无人选中的码字收不到任何梯度、原地不动 → 数据分布移动后它们离得更远 → 更不会被选中——**死码的正反馈死锁**。

代码里立了四道防线（按介入时机排序）：

**防线 1：kmeans 冷启动（122-134 行）**——训练第一步用首个 batch 的随机样本**直接赋值** codebook（`tf.assign`，非梯度更新）。码字从数据分布出发而不是随机噪声，从源头减少"初始就无人认领"的码字。

**防线 2：commitment loss（③，153 行）**——encoder 输出贴住码字，间接让每个码字的"势力范围"稳定，减少边界抖动导致的选中漂移。

**防线 3：diversity loss 拉活死码（170-181 行）**——正面强攻死锁：

```python
dead_mask = ema_usage < 1.0                       # EMA 判定死码
random_targets = sg(gather(inputs, random_idx))   # batch 内随机采样
loss_diversity = Σ dead_mask × ‖codebook − random_targets‖² / (num_dead + ε)
```

对每个死码，把它拉向一个**随机采样的 encoder 输出**（sg 保证只动 codebook 不反过来扰动 encoder）。直觉：把无人认领的码字直接搬到数据点旁边——下一个 batch 它就可能被 argmin 选中，死锁打破，②的常规梯度接管。注意分母 `num_dead` 做了归一化，死码数量波动时损失量级稳定。

**防线 4：EMA 死码检测的超参调优（165-172 行）**——检测器本身的灵敏度：`ema_usage` 以 decay=0.95 跟踪（`new = 0.95·old + 0.05·batch_usage`），阈值 1.0 判死。Round 2 的两组调优：decay 0.99→0.95（约 20 个 batch 就能识别新死码，而不是 ~100 个）、阈值 0.5→1.0（让"低频但不为零"的码字也参与复活）。检测越快越宽，防线 3 介入越早。

**为什么 entropy loss（183-192 行）没有成为第五道防线**：它基于 soft assignment（`softmax(-distance)`）的平均分布算 `max_entropy − entropy`，理论上鼓励码字使用均匀。但 v4c 实测**判负**——unique 反而崩到 6.7%。事后归因：soft 梯度推着 encoder 输出向"使用均匀"挪动，反而干扰了语义聚类本身的目标（把语义相近的样本硬拆给不同码字）。**结构指标（均匀使用）不等于语义指标（好聚类）**——这与 1.4 节"代理指标 ≠ 收益"的方法论教训完全同构。

最终效果（v4g 生产版）：L0/L1/L2 码本使用率 90.9% / 94.0% / 92.4%，死码问题基本治理。


#### 评估体系：训练循环内建的六类指标（build_rq_vae_metrics，323-419 行）

eval 模式下（308-317 行把中间张量全部导出），metrics 覆盖：

| 指标 | 含义 | 对应质量维度 |
|---|---|---|
| `reconstruction_cosine` / `reconstruction_mse` | 重构保真 | ① 必要条件 |
| `layer_N_codebook_usage_rate` | 每层码本使用率（直方图统计非零桶占比） | ② 结构 |
| `layer_N_avg_quantization_distance` | 每层最近邻距离（越小=该层拟合越好） | ① |
| `layer_N_quantization_mse` | 每层量化误差 | ① |
| `layer_N_residual_norm_mean` / `next_residual_norm_mean` | 量化前后残差范数 | ② |
| `layer_N_residual_reduction_ratio` | 残差衰减率（该层吃掉的残差比例） | ② |

这套「整体 + 分层」的指标设计让 1.3 节的版本演进有了逐层归因能力——比如 v5a 扩容后 recon 微升但 L0 使用率暴跌（83%→19%），可以直接定位到「L0 码本坍缩」而非笼统的「模型变差」。

> 注：本节基于基础版 `rq_vae.py` 源码（kmeans 初始化 + 四项损失 + STE）；1.2 配置中的 `normalize_layers: [0, 1]`（v4e 分层归一化选码）是该版本之上的迭代改动，不在本文件中，其机制见 1.3 版本演进表。


### 1.3 版本演进：一轮一变量的实验纪律

| 版本 | 唯一改动 | Gate 判定 |
|---|---|---|
| v1–v3 | 基础迭代（两层 encoder、kmeans 初始化、sum 合并） | v3 基线 unique 48.1%、L1 lift 23.9x |
| v4a | 纯 bugfix（F1-F5），与 v3 算法等价 | ✅ 通过（兼作噪声底测量） |
| v4b | 量化层数 Q=3→4 | ✅ 通过（unique 44.9%→78.5%，最大单轮收益） |
| v4c | + entropy loss (w=0.1) | 🔴 判负回滚（unique 崩到 6.7%） |
| v4d | 全层 L2 归一化选码 | 🟡 混合不采纳（深层受损） |
| **v4e** | **仅 L0/L1 分层归一化** | ✅ **通过（unique 76.5%、L1 lift 30.2x）** |
| v4f | K=256→512 | ⚪ 无收益不采纳 |
| **v4g** | **v4e 模型 + 新数据管线（uid 去重 + SID 表带 emb）** | ✅ **生产版本**（unique 77.9%、L1 lift 32.8x、max_cluster 99,717→1,523） |
| v5a | 扩编解码器（encoder [512,256,64]） | 🔴 判负：recon 升到 0.5586 但 **L0 码本坍缩**（ppx 83→19%），lift 跌到 6.2x |
| v5b | sum→concat 合并 | ⚪ 不采纳：recon 无收益，证伪"sum 混叠是重构瓶颈"假设 |
| v5c | 扩容 + commitment 0.05 | 待启动（v5a 确诊机制的修复性组合） |

这一节有三个值得单独展开的实测发现：

**1. 重构保真钉死在 0.552**（reconstruction_cosine，v4 全系列一致）——已达编解码器容量天花板。v5a 扩容虽然把 recon 提到 0.5586，但证明了 **recon 升 ≠ SID 好**：L0 码本坍缩、lift 暴跌。扩容必须同步加强量化约束，这正是 v5c 的由来。

**2. 噪声底是所有判定的前提**。v4a（与 v3 算法等价的纯 bugfix 重跑）给出了噪声底：unique ±3pp、lift ±20%、ppx ±16pp。后续所有"提升/持平"的判定都以超噪声底为准——没有这一步，v4b 的 78.5% 和 v4c 的 6.7% 都可能是噪声。

**3. 数据侧的关键修复**：同一 uid 的 embedding 有 kafka 每日重发漂移，infer 按 uid 取最新、train/eval 再按 embedding 去重（1540 万 item → 570 万 distinct emb，dup 64.3%）——不去重直接喂模型等于训练集自带 64% 的重复样本。v4g 的码本使用率：L0 90.9%、L1 94.0%、L2 92.4%，死码问题基本治理。

### 1.4 SID 质量评估体系（工具化沉淀）

`tools/sid_quality_eval.py` + `sid_quality_principles.md` 定义了四维评价框架，这是本链路最有复用价值的方法论资产：

| 维度 | 指标 | 能证明 | 不能证明 |
|---|---|---|---|
| ① 重构保真 | recon_cosine / mse | 必要条件 | ❌ 重构好≠有语义（自编码器可以死记硬背） |
| ② 结构性质 | unique_ratio / perplexity / 簇分布 | 区分度容量、碰撞治理 | ❌ 结构好≠语义对 |
| ③ 语义一致性 | hit_rate / **lift**（embedding 近邻伪标签） | SID 学到语义结构 | ❌ 代理指标≠下游收益 |
| ④ 下游效果 | 检索 recall / CTR AUC | **唯一终极裁决** | — |

一个关键的数学细节：随机撞码 baseline = **Σp_c²**（Simpson 碰撞指数），hit_rate 必须除以它得到 lift 才有信息量——裸看命中率会被碰撞率差异欺骗。口径纪律同样重要：碰撞率必须用 embedding 去重级计算，uid 级和 embedding 级的差异实测可达 **3 倍**。

---

## 二、seq2seq：用 SID 序列预测"下一个兴趣"

### 2.1 任务定义

- **输入**：用户历史约 5 年的广告创意互动序列（hive 表 `ads_user_stream_guidance_bhv_seq_online_yuanfei3`，每用户一行的 tsid 逗号串），经 SID 字典翻译成语义 ID 序列；
- **输出**：下一个点击 item 的 SID——**序列生成任务**：3 层码字逐层自回归解码，beam search 输出 top-20 候选；
- **落表**：推理结果写回 `cpl_upfans_tsid_dssm_tb` 分区 `dt={date}_seq2seq_vX`（`logid`=uid，`prob`=20 个候选 SID），供下游 cpl_mix 取用。

### 2.2 模型结构（PyTorch 手写 Transformer，~1280 行）

![Seq2Seq Transformer 模型结构](/blog/images/seq2seq_architecture.svg)

```yaml
model_name: seq2seq_transformer
max_history_len: 8           # 历史序列长度（历史实验最优 12，生产用 8）
semantic_size: 3~4           # SID 层数（v3/v5 用 3 层配 rq_vae_v2；v4gcpl 用 4 层配 v4g）
codebook_size: 256
user_size: 1000000           # uid 哈希到 1M 槽位的 user embedding
embedding_size: 32           # d_model
encoder_layers_num: 3        # 各 3 层，post-LN 残差，4 头 / d_ff 1024（代码默认）
decoder_layers_num: 3
dropout: 0.1
topK: 20                     # beam size（实验最优 50，生产 20；75/100 会 OOM）
beam_search_type: global
optimizer: Adam lr=0.001, weight_decay=1e-4
batch_size: 4096（训练）/ 512（推理）
GPU: 4×4090 48G（k8s ml-submit）
```

输入侧设计：`[user_emb, history_semantic_emb]` 拼接进 encoder（序列长 1+8）；历史每级码字加 `level*256` 偏移查**共享语义词表**（(256+1)×3=771，padding token=256），3 级 concat 96 维投影到 32 维。Decoder 训练用 teacher forcing（`[BOS, label 前缀]` + 因果 mask），输出头默认共享单层 32→256。

### 2.3 样本构造（hadoop streaming MR）

- **翻译**：tsid 序列 → SID 序列（见 2.4 fast_sid_translate）；
- **切窗**（`parquet_mapper_seq2seq.py`）：每用户滑动窗口，窗长 9（8 历史 + 1 label），步长 7，min_history_len=2；**从尾部往回切**（优先最新数据），序列 ≤7 整段成样本；
- **产出**（`parquet_reducer_seq2seq.py`）：Parquet 三列 `labels`（第 9 个 item 的 SID）、`history_semantic`（前 8 个 SID 展平，不足补 256）、`uid`。规模约 **10 亿样本/天**；
- **predict 差异**：只取每用户最新 8 个 item，且只保留未来 2 天有 CPL 曝光的用户（join 曝光表过滤）；
- 训练**每天从零重训 1 epoch**（无 warm start）；导出走 `torch.export` + **AOT Inductor 编译**为 `aoti.pt2` 部署。

### 2.4 数据工程亮点：fast_sid_translate

SID 翻译最初的 SQL 是 explode → join → 两次全量 shuffle 排序 → collect_list，train 33 分钟、predict 38 分钟。优化后认识到：**行为表每用户一行、翻译是纯 map 端字典查找**，改为：

1. item SID 字典一次性导出（`group by logid, max(prob)` 去重，13.2M 行/387MB，`-cacheFile` 广播）；
2. train：map-only streaming 直译；predict：先做一次 uid 过滤 join（不 explode）再直译。

**效果：train 33→7 分钟（4.7×）**，predict 约 1.5-2×，且新旧输出行数完全一致、抽样字节级一致（唯一差异是过滤了 pv_uid 长度≤5 的退化 uid，顺带消除了一个数据倾斜源）。

### 2.5 关键工程细节

- **valid-SID 前缀约束**（v4 起生效）：beam search 每步用 `StaticSmallHashTable` 查 rq_vae 产出的有效 SID 前缀集合，非法码字 logits 置 -inf——无效 SID 从 170 万降到约 7 千；
- **beam 得分 legacy 模式**（softmax 概率求和累加）数学上非严格序列概率，已列为待修问题；`logprob` 模式为可选项；
- `cpl_tsid_filter`（把行为序列限定为 CPL 广告空间）在实验轮次中带来 **10 倍 L3 hit 提升**，但生产 v3-v5 未启用——这是明确的待挖掘项；
- yaml 里的 `token_accuracy` 指标在代码中未找到注册实现，训练中评估主要看 loss，真正的命中率评估走离线链路。

### 2.6 评估体系与基线

离线评估链路（`workspace/eval/seq2seq_eval_v2.sh`）：SID 分布统计 + L1/L2/L3 hit@K、MRR、NDCG、hierarchical_score。针对 beam search 命中率固有问题设计了多指标：

- **Precision@K** = Hit/K：惩罚大 K——K→∞ 时命中率趋近 100% 失去区分度；
- **MRR**（命中排名倒数）：反映排序质量。

最后一次完整命中评估（seq2seq_v3，20260601 码本）：**L1 hit@20 = 8.85%、L3 hit@20 = 0.73%**。记住这两个数字——它们直接决定了下游 cpl_mix 里"语义命中"特征的信号上限（命中太稀疏）。

### 2.7 版本线

`seq2seq_v1 → v3（生产版，配 rq_vae_v2 3 层码本）→ v4（fast_sid_translate + valid-SID 约束）→ v4gcpl（换 rq_vae_v4g 4 层码本 + CPL 空间实验）→ v5（valid 集按日刷新）`。工作区还沉淀了 `agent_prompt.md` 驱动的"训练→推理→评估→分析→优化"十轮自动迭代 agent 流程（r1-r269 轮实验记录）。

---

## 三、cpl_mix：SID 特征效果的最后裁决

### 3.1 项目定位：延迟归因 × 非延迟归因双框架

cpl_mix 是 CPL（Cost Per Lead）广告转化预估模型工作区（关于其延迟归因机制的详细拆解，见[《CPL Mix 转化模型解析》](/post/cpl_mix_delayed_feedback)），一套数据流水线跑两套归因框架：

| | 延迟归因（实际训练） | 非延迟归因（配置就绪） |
|---|---|---|
| model | **star_v4**（`multi_scene_restore_v2.py`） | **esmm_ple_epnet**（ESMM 双塔 + PLE 多任务） |
| label | 外部 14 天归因窗口的 `deep_conv`（`use_external_label=1`, `label_attr_days=14`，label 从 `cpl_deep_auxiliary_label` 表按 mark_id 回填） | label_num=2（点击+转化，ESMM 全空间建模） |
| 训练 workspace | `model_cpl_mix_p5_base/base2/exp4` | `cpl_mix_attribution_p5/p6/v4g`（当前主要作数据生成区） |
| loss / 指标 | sigmoid_cross_entropy + AUC | esmm_sigmoid_cross_entropy + esmm_ctr/cvr/ctcvr_auc |

数据流：DataWorks API 触发上游 → `run_incr_xfea_data.sh` 滚动生成 xfea 样本（day/hour/minute 三档）→ hive 阻塞等待 seq2seq 的 T-2 分区 `_SUCCESS` 后 left join → tfrecord（负采样 0.05 + 延迟 label 回填）→ `run_incr_model_window.sh` 常驻增量训练循环（restore_hook 热启）→ 次日 AUC 评估 → **上传门控**（auc_min=0.87 / gap ±0.10，实验版放宽为 0.50 只评估不上线）。

SID 的三个字段全部经 `output_add_field_name` 原样透传（不经 xfea 特征工程）：

- `next_semantic_list`：`dt={T-2}_seq2seq_v5`，join key `pv_uid`（用户），20 个候选 SID（pad=256）；
- `target_semantic`：`dt={T-3}_rq_vae_v2`，join key `tsid_unique_id`（物料），`max(prob)` 去重（修过 4.3 倍 fan-out 事故）；
- `hist_semantic_list`（p6/v4g）：用户历史行为 SID 序列。

### 3.2 模型侧：star_v4 与语义分支

- 双塔结构：wide/deep 稀疏特征（~190 slot）+ 序列特征 + domain_slot(21) 多场景 + ppnet + auxiliary network；FCN [128,128,128,32]，Adagrad lr=0.01；
- `init_sid_embedding()` 专用语义分支：`semantic_emb` 词表 (256+1)×3（层级偏移碰撞 bug 已修），支持 `semantic_process_mode: flatten / mask_pool / self_attention / target_attention` 四种编码；
- tfrecord 侧两类派生特征（`predict_serving.py` 有完全镜像实现保证训练/打分一致）：
  - **离散匹配特征**（槽位 1101-1110）：match_l1/l12/l123_top5、first_hit_rank、cov_state 等 10 个；
  - **连续相似度特征**（槽位 1111-1115）：用 `sid_codebook.txt` 重建向量做 cosine（sim_max/mean/top1/ranksum/argmax_rank），分桶 0-19。

### 3.3 第一轮：SID 编码方式实验（p1-p3）

| 版本 | semantic_process_mode | 编码方式 | 9 天 AUC diff |
|---|---|---|---|
| base | 不使用 | — | — |
| p1 | mask_pool | 3 层码 mean → masked mean pool | -0.15pt |
| p2 | self_attention | 24 维/候选 + 2 头 Transformer + masked pool | **-1.22pt**（显著负向） |
| p3 | target_attention | deep_inputs 为 query 的 4 头 cross-attention | -0.04pt |

剔除首日冷启动后 base/p1/p3 完全打平（8 天均值 0.7972±0.0001）。根因五条诊断：缺 target 交互 / 注入位置太浅 / 正例太稀（~2000/天）喂不起新分支 / **上游目标错位**（seq2seq 预测的是粉条互动 next item，而 label 是 CPL 深度转化）/ 评估噪声带宽 ±0.3-0.5pt。

### 3.4 第二轮：匹配特征与假设检验（exp4-exp8 + 上游 P0 裁决）

先以 base2（AA 同配置重训）确定噪声带宽：21 天配对均值 2σ ≈ **±0.07pt**。之后逐项消融：

| 实验 | 内容 | 21 天 AUC diff | 判定 |
|---|---|---|---|
| base2（AA） | 同配置重训 | +0.002 | 噪声基准 |
| exp4 | 离散匹配特征（slot 1101-1110） | +0.016 | 噪声内 |
| exp5 | + 连续余弦相似度（slot 1111-1115） | +0.000 | 噪声内 |
| exp6 | 匹配特征 + next_semantic_list target_attention | +0.021 | 噪声内 |
| exp8 | 仅 hist_semantic_list target_attention | -0.001 | 噪声内 |
| DIN 系列（din/din2/din3） | 三个注入位置变体 | -0.30 ~ -0.32pt | **全部显著负向，方向放弃** |

**上游 P0 裁决（关键转折）**：10.1 亿曝光的 within-ad 检验显示 hist-L1 命中 lift=0.90（显著 <1）——**语义命中在广告内比随机还差**。这不仅说明 cpl_mix 侧持平，连 hist×target 这个方向本身都不成立。

**终局结论**：SID 语义匹配特征家族在 CPL 场景**持平（判死）**。根因：场景收益上限低（正例极稀）+ 唯一正确形态的特征信号支撑太小（精确 SID 命中率仅 0.15%、L1 命中 5.2%）+ 上游目标错位（预测互动≠预测转化）。剩余唯一待验证方向：**target SID 辅助任务**；无信号即止损。

### 3.5 评估体系

- 日粒度 AUC：hadoop streaming 两级（pb 打分 1024 分桶 + 中间统计），reduce 出 **all AUC**（全样本）与 **self AUC**（仅延迟 label 命中样本，正例约 320/天）、Logloss、gap（预估 CTR 相对偏差）；
- **上传门控**：auc_min=0.87 / gap ±0.10（线上版），实验版放宽为 0.50 只评估不上线；
- 报告纪律：21 天逐日配对 diff、AA 对照定噪声带宽；GAUC 在 reduce 脚本中仍是占位未实现。

---

## 四、链路总结：数据流全景

```text
ad_gen_model_feature_huizhu1 (item emb 512d, hive, kafka 每日落表)
    │ rq_vae (TF, v4g 生产版: 4 层×256 码本, 分层归一化, diversity loss)
    ▼
cpl_upfans_tsid_dssm_tb (item→SID 字典分区 dt={date}_rq_vae_vX)
    │ seq2seq (Torch Transformer 3+3 层, 每日重训, aoti.pt2 部署)
    │   输入: ads_user_stream_guidance_bhv_seq (用户 5 年行为, map-only 翻译, 滑窗 8+1)
    │   约束: valid-SID 前缀剪枝 (无效 SID 170 万→7 千)
    ▼
cpl_upfans_tsid_dssm_tb (uid→next_sid_list top20, 分区 dt={date}_seq2seq_vX)
    │ cpl_mix hive (T-2 分区, left join by pv_uid)
    ▼
xfea tfrecord → star_v4 (延迟归因 14d deep_conv label) → AUC 评估
```

现状与后续：

- **rq_vae**：v4g 为生产版本（码本同源冻结，`round_infer.sh` 每日增量推理补新 item，valid_semid 从 426 万逐日增长到 589 万+）；v5c（扩容 + 加强 commitment）是下一个待启动的修复性实验；
- **seq2seq**：生产版为 seq2seq_v3（配 rq_vae_v2 码本，L1 hit@20=8.85%），v4gcpl 开始对接 v4g 4 层码本；`cpl_tsid_filter`（CPL 空间过滤，实验中 10× L3 hit 提升）生产未启用，是明确的待挖掘项；
- **cpl_mix**：语义匹配特征家族已判死（exp4-8 全部持平，hist×target 方向被上游 P0 裁决否决），仅剩 target SID 辅助任务一个方向待验证，无信号即止损。

---

## 五、方法论沉淀（三个项目共通）

1. **代理指标 ≠ 收益**。SID 四维质量框架的前三维（重构/结构/语义）只用于筛选，唯一裁决是下游 AUC——而本链路下游的最终裁决是"持平"。上游质量好不保证业务收益，这条经验比任何单点优化都值钱。

2. **噪声底先行**。v4a 等价重跑测 SID 指标噪声（±20% lift），base2 AA 重训测 AUC 带宽（±0.07pt）——没有噪声底，所有"提升/持平"结论都是盲判。exp4 的 +0.016 看着像提升，放进 ±0.07pt 的带宽里就是噪声。

3. **单变量 + Gate 前置**。rq_vae v4 系列每轮只改一个变量、门槛开跑前写死；p5 的 exp4-8 逐项消融。变量一多，收益无法归因，失败无法定位。

4. **口径先于数值**。碰撞率 embedding 级 vs uid 级差 3 倍，AUC 配对必须同评估日同样本（crc32）——多个历史误判都是口径污染，不是模型问题。

5. **数据工程价值**。fast_sid_translate 4.7× 提速、rq_vae embedding 去重防过拟合——链路里工程优化与模型优化同样关键。一次 explode+shuffle 的代价，可能抵消模型侧一整轮实验的收益。

---

> 本文基于三个项目工作区的一手配置与实验报告整理（rq_vae/ workspace 文档、seq2seq_torch2/ reports、cpl_mix/ 诊断与实验报告），所有数字均来自项目内实测记录。模型结构图基于源码与配置绘制。
