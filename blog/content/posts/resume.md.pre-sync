---
title: 个人简历
date: '2026-10-02'
excerpt: >-
  资深算法工程师，10
  年机器学习与推荐/广告算法经验。中国人民大学理论物理硕士，先后任职于晶泰科技、阿里巴巴、BIGO、新浪微博，覆盖计算广告精排、多场景预估、延迟反馈建模、创意优选等核心方向。
tags:
  - 简历
---

## 基本信息

**赵会铸** · 资深算法工程师

- 出生年月：1990年10月 · 民族：汉族 · 籍贯：河北邢台
- 工作年限：10 年
- 联系电话：18001090187
- 电子邮箱：zhaohuizhu@alu.ruc.edu.cn

---

## 技能特长

- 熟练掌握 Python、C++ 编程，熟悉 PyTorch / TensorFlow 1.x（Keras）双栈开发与模型重构
- 熟练掌握分布式训练与在线推理架构：多卡 GPU 训练、小时级增量训练链、predictor 在线服务、Redis 向量缓存
- 深入理解计算广告核心模型：DeepFM、ESMM、STAR 多场景、PPNet 个性化门控、DSSM 双塔、GSU/ESU 长序列注意力、延迟反馈建模；熟悉语义 ID / 生成式推荐方向（RQ-VAE、自回归序列生成、beam search）
- 熟练掌握 Spark、MapReduce 等大数据处理框架，熟悉 Hive SQL 样本管道
- 熟悉 Linux 操作系统、Git 版本控制；具备严格的实验方法论（配对评估、消融验证、因果消融、功效分析）
- 通过 CET6，具有良好的英文文献阅读能力

---

## 教育背景

- **硕士** 2012.09 – 2015.07 · 中国人民大学 · 理论物理
  - 北京市优秀硕士毕业生，研究生国家奖学金
- **学士** 2008.09 – 2012.07 · 河北工业大学 · 工程管理
  - 天津市大学生数学竞赛一等奖，全国大学生数学竞赛赛区三等奖，天津市大学生物理竞赛二等奖

---

## 工作经验

### 新浪微博 · 资深算法工程师（2021.09 – 至今）

负责微博广告排序模型的开发与优化：CPL（销售线索）、涨粉、APP 深度转化、导流电商等多业务精排模型；主导模型体系的系统性诊断与重构，建立"测量先行"的实验方法论；负责精排近线学习升级（数据进模型时间 4 小时 → 1 小时）；完成核心模型 TensorFlow → PyTorch 迁移；搭建创意优选双塔模型线上体系；从 0 到 1 跑通 SID 语义 ID 生成式链路（RQ-VAE 量化 → Seq2seq 兴趣预测 → 精排接入）。

### 北京有半岛科技有限公司（BIGO）· 高级算法工程师（2019.08 – 2021.09）

负责 Likee 短视频推荐 Rerank 阶段从 0 到 1 的搭建与持续优化，包括内容多样性、混排 & 功能队列及 Session 策略；多个策略全球推全，用户时长累计提升约 12%。2020 年度优秀员工（Top 10%）。

### 阿里巴巴 · 数据技术与产品部 · 高级算法工程师（2018.03 – 2019.08）

负责新零售品牌潜客推荐服务，构建用户-品牌-门店人群推荐模型（DNN），覆盖 30+ 品牌、1000+ 门店，品牌获客成本平均下降 23%，引导成交占门店同期 12%。

### 晶泰科技有限公司 · 算法工程师（2016.01 – 2018.03）

机器学习算法组负责人。将深度学习应用于新药研发：VAE 生成分子库、QSAR 定量构效关系建模、蛋白质折叠与结合力预测；搭建基于 TensorFlow 的算法框架（CNN、RNN、GNN）。

---

## 项目经验

### CPL 广告精排模型：STAR 多场景 + 多模态长序列（微博）

**技术栈**：DeepFM · STAR 多场景拓扑 · PPNet 个性化门控 · GSU/ESU 目标注意力 · 小时级增量训练

负责 CPL 精排主模型的结构设计与迭代：DeepFM 打底（5e7 哈希词表、8 维共享 embedding、sqrt pooling），两域 STAR 分域 FCN 每层独立参数，PPNet 以用户特征生成门控实现个性化，SimTier 多模态分数统计与 GSU+ESU 长序列目标注意力增强行为序列建模；解决小时级增量训练下的词表固定、BN 训推一致性等工程问题。

### CPL Mix 转化模型：延迟反馈下的两段式训练（微博）

**技术栈**：PyTorch · PEPNET_STAR（Wide+FM+Deep+PPNet）· 延迟反馈建模 · 全目标离线评估

CPL 转化标签存在约 14 天延迟归因，任何近期样本的 label 都是删失的。负责该模型的诊断与优化：

- 设计 day（T-14 完全归因样本，日级更新）+ minute（近期窗口，60 分钟更新）两段式训练，每轮 minute 基于最新 day 模型重训，避免增量漂移；
- 厘清两类语义不同的负采样（延迟归因补偿采样 vs 成本优化 0.05 固定采样）与推理校准公式的关系，指出归因 bucket 静态配置、样本年龄口径不一致等系统性隐患；
- 优化目标为 14 天最终转化概率 P(Y₁₄=1|X)，建立覆盖四个目标的全目标离线评估体系；主导 TensorFlow → PyTorch 重构。

### CPL/涨粉创意优选双塔模型：DSSM + Gate（微博）

**技术栈**：DSSM 双塔 · SceneGate 场景门控 · Redis 多版本向量缓存 · predictor 在线推理

从 0 到 1 搭建创意优选线上体系：用户塔（LR+FM+DNN → 8 维向量 + user_bias）与广告塔联合训练，一份权重两个导出视角——用户塔部署 predictor 在线实时算向量，广告塔离线批量算创意向量写入 Redis（多版本共存支持 AB 实验）；线上创意优选服务以 sigmoid(cosine×10 + user_bias) 打分选优。

### SID 语义 ID 三级链路：内容理解注入广告精排（微博）

**技术栈**：RQ-VAE 残差量化 · PyTorch Transformer（手写）· beam search · hadoop streaming · 日级 10 亿样本

从 0 到 1 跑通"item embedding → 语义 ID → 生成式兴趣预测 → 精排特征"的完整生成式链路，三个子项目：

- **RQ-VAE 语义量化**：将 512 维 item embedding 残差量化为 4 层×256 码本的层级语义 ID（约 570 万物料）；一轮一变量迭代 12 个版本，通过分层归一化选码、diversity loss 治理死码、embedding 级去重（1540 万 → 570 万，消除 64% 重复样本），码本使用率达 90%+、语义近邻 lift 32.8x（历史最优）；实测发现 Adam 导致码本崩溃、必须 Adagrad 等反直觉结论；
- **Seq2seq 生成式预测**：手写 ~1280 行 PyTorch Transformer（3+3 层、beam search top-20），将"下一个兴趣"建模为 SID 层级自回归生成；beam 内 valid-SID 前缀剪枝把无效候选从 170 万降到 7 千；数据工程上把 explode+shuffle 的 SID 翻译改为 map-only 字典广播直译，训练数据构造提速 4.7×，支撑日级约 10 亿样本；
- **精排接入与效果裁决**：SID 三路特征（next/target/hist）接入 CPL 转化模型（延迟归因框架），设计离散匹配 + 连续相似度两类派生特征；以 AA 重训定噪声带宽（±0.07pt）后逐项消融 8 轮实验，最终以 10.1 亿曝光的 within-ad 检验裁决方向——结论"持平"并止损；
- **方法论沉淀**：建立 SID 四维质量评估框架（重构保真/结构性质/语义一致性/下游效果，含 Simpson 碰撞指数校正的 lift 指标）；坚持"噪声底先行、单变量 + Gate 前置"的实验纪律——上游最优不等于业务收益，用最小成本完成方向裁决本身就是这条链路最有价值的产出。

### CPL 广告 CTR 预估模型系统性诊断与优化（微博）

**技术栈**：TensorFlow 1.x · 增量学习 · 50M 稀疏词表 · 日级亿级样本 · 小时级增量训练链 · 双卡 GPU

模型迭代陷入瓶颈期（连续多轮结构改进收敛在 ±3bp），目标 AUC +100bp。以"测量先行"的思路重构整个迭代体系：

- 自研 checkpoint 审计工具（参数漂移分析、Adagrad 累加器审计），在冻结模型上构建全特征覆盖的分组掩码消融管道（216 特征 slot × 18 语义组 × 12 条并行实验链），首次绘制模型特征价值全景图，定位占总信息量 20% 的头部特征与 30% 的空转特征组；
- 通过累加器审计发现稀疏 embedding 有效学习率恒定不退火（长尾特征无法形成记忆），设计 5 个数量级的剂量-响应实验锁定最优配置，**单超参改动获得全量 AUC +13.7bp（80 评估窗口全胜、27 天周期验证），超过此前全部结构优化收益之和**；
- 主导 UPE 原型表征增强模块全周期迭代（门控改写、原型库设计、向量门控等 12 个版本对照实验，80 窗口配对评估 +2.9bp），沉淀严格的增量链对照实验规范（冷启动对齐、同窗配对、多时点复现）；
- 以训练期删除 + 推理期掩码双验证法证伪 id 类特征的记忆通路价值，推动特征瘦身（零精度损失削减 6×50M embedding 容量）与"周期性全量重训 + 增量微调"架构演进。

### 微博广告精排近线学习升级（微博）

升级排序模型数据处理与训练代码库，提升模块化与鲁棒性，支持多业务并行开发；参与精排模型近线学习升级，将数据进入模型时间由 4 小时缩短到 1 小时，显著提升模型时效性。此外负责 APP 深度转化模型优化：合并多个深度链路样本训练多任务模型共享参数，结构升级为 ESMM+Transformer，训练样本扩大到全样本空间、与线上推理分布对齐；设计精排动态负采样方案（按广告计划规模动态采样比例 + loss 动态加权，保证模型预估 gap 不受采样影响）。

### Likee 短视频推荐多样性优化（BIGO）

在 Rerank 阶段解决相似内容密集、单调问题：基于标签的规则打散、用户置信兴趣点慢进/非置信兴趣点快退、基于标签与视频 Embedding 的 MMR/DPP 算法、强化学习 Session 维度多样性优化。项目累计提升用户时长 8%、留存 5%。

### 新零售门店潜客人群推荐（阿里巴巴）

覆盖阿里智慧门店约 500 家品牌、20 万家门店，每天从近千亿样本中产出约 10 亿门店潜客；recall（规则、协同过滤）+ rank（DNN、XGBoost）两段式架构，支持 1000+ 门店潜客营销，超 50% 形成常态化运营，品牌获客成本平均下降 23%。

### 分子药学性质预测（晶泰科技）

开发分子图卷积模型（Graph CNN），以分子拓扑图为输入对原子/键信息进行图卷积，迭代提取分子特征表示用于分类/回归预测；保证原子/键排序不变性（order-invariance），相比传统机器学习模型获得更好的泛化能力。

---

## 论文发表

- Deviation from the Maxwell-Cattaneo law: the role of the asymmetric interactions. **Huizhu Zhao**, Lei Wang. *Phys. Rev. E* **92**, 042136
- Heat-current correlation loss induced by finite-size effects in a one-dimensional nonlinear lattice. Lei Wang, Lubo Xu, **Huizhu Zhao**. *Phys. Rev. E* **91**, 012110

---

## 个人评价

- 自学能力强，能快速学习新技术；具备从物理研究带来的机制分析素养，习惯"假设 → 实验 → 证伪 → 修正"的严谨工作方式
- 认真负责，严谨好学，抗压能力强，具有较强的适应力
- 积极向上，乐观，热情开朗，兴趣爱好广泛，与人相处融洽

---

## English Version

Below is the same résumé in English.

### Basic Information

- **Huizhu Zhao** · Senior Algorithm Engineer
- 10 years of experience in machine learning, recommendation, and advertising
- Born: October 1990
- Phone: +86 18001090187
- Email: zhaohuizhu@alu.ruc.edu.cn

### Skills

- Strong in Python and C++. Comfortable with both PyTorch and TensorFlow 1.x (Keras), including rebuilding models.
- Hands-on with distributed training and online serving: multi-GPU training, hourly model updates, predictor services, and Redis vector caches.
- Solid grasp of the main ad-ranking models: DeepFM, ESMM, STAR (multi-scenario), PPNet, DSSM (two-tower), GSU/ESU long-sequence attention, and delayed-feedback modeling. Also familiar with semantic IDs and generative recommendation (RQ-VAE, autoregressive generation, beam search).
- Experienced with Spark, MapReduce, and Hive SQL for large data pipelines.
- Comfortable with Linux and Git. Careful, experiment-driven approach: paired tests, ablations, and power analysis.
- CET-6; able to read English research papers.

### Education

- **M.Sc., Theoretical Physics** — Renmin University of China, Sep 2012 – Jul 2015
  - Outstanding Master's Graduate of Beijing; National Graduate Scholarship
- **B.Eng., Engineering Management** — Hebei University of Technology, Sep 2008 – Jul 2012
  - First prize, Tianjin College Mathematics Competition; third prize, National College Mathematics Competition (regional); second prize, Tianjin College Physics Competition

### Work Experience

**Sina Weibo — Senior Algorithm Engineer (Sep 2021 – present)**

- Work on ranking models for Weibo ads: CPL (sales leads), follower growth, app deep conversions, and e-commerce traffic.
- Led a systematic review and rebuild of the model stack, and set up a "measure first" approach to experiments.
- Moved data-to-model time from 4 hours to 1 hour (near-line learning).
- Migrated core models from TensorFlow to PyTorch.
- Built an online system for creative selection with a two-tower model.
- Built a semantic-ID (SID) pipeline from scratch: RQ-VAE quantization → sequence-to-sequence interest prediction → ranking features.

**BIGO — Senior Algorithm Engineer (Aug 2019 – Sep 2021)**

- Built and improved the reranking stage of Likee short-video recommendation from scratch: content diversity, mixed and feature queues, and session strategies.
- Several strategies were rolled out worldwide, lifting total user time by about 12%.
- Named a top 10% performer of the year in 2020.

**Alibaba — Data Technology & Products, Senior Algorithm Engineer (Mar 2018 – Sep 2019)**

- Built a recommendation service for likely new customers of retail brands, using a user–brand–store DNN model.
- Covered 30+ brands and 1,000+ stores; cut average customer acquisition cost by 23%, with driven deals making up 12% of store sales in the same period.

**XtalPi (QuantumPharm) — Algorithm Engineer (Jan 2016 – Mar 2018)**

- Led the machine learning group. Applied deep learning to drug discovery: VAE-generated molecule libraries, QSAR models, and protein folding and binding-affinity prediction.
- Built a TensorFlow-based framework (CNN, RNN, GNN).

### Projects

**CPL ad ranking: STAR multi-scenario + multimodal long sequence (Weibo)**

*Stack: DeepFM · STAR · PPNet · GSU/ESU · hourly model updates*

- Designed and iterated the main CPL ranking model: a DeepFM base (50M hashed vocabulary, 8-dim shared embeddings, sqrt pooling), two-domain STAR with separate FCN parameters per layer, PPNet gates generated from user features, plus SimTier multimodal scores and GSU+ESU long-sequence attention.
- Solved engineering issues under hourly updates: a fixed vocabulary and consistent BatchNorm between training and serving.

**CPL Mix conversion: two-stage training under delayed feedback (Weibo)**

*Stack: PyTorch · PEPNET_STAR (Wide+FM+Deep+PPNet) · delayed feedback · full-target offline evaluation*

- CPL conversion labels arrive about 14 days late, so recent samples are censored. I diagnosed and improved the model:
- Built two training stages: a "day" model on fully attributed (T-14) samples, updated daily, and a "minute" model on a recent window, updated every hour. Each minute round restarts from the latest day model to avoid drift.
- Separated two kinds of negative sampling (extra negatives to compensate for late attribution vs. fixed 0.05 sampling for cost) and linked them to the serving calibration formula. Pointed out risks such as fixed attribution buckets and inconsistent sample-age definitions.
- Optimized for the 14-day conversion probability P(Y₁₄=1|X) and built an offline evaluation covering four targets. Led the TensorFlow → PyTorch rewrite.

**Creative selection with two towers: DSSM + gate (Weibo)**

*Stack: DSSM two-tower · scene gate · versioned Redis vector cache · predictor serving*

- Built the online creative-selection system from scratch. Trained a user tower (LR+FM+DNN → 8-dim vector + user bias) together with an ad tower.
- One set of weights, two export views: the user tower runs online in predictor for real-time vectors; the ad tower runs offline in batches and writes creative vectors to Redis, with several versions for A/B tests.
- The online service picks the best creative using sigmoid(cosine × 10 + user_bias).

**Semantic IDs: bringing content understanding into ad ranking (Weibo)**

*Stack: RQ-VAE · hand-written PyTorch Transformer · beam search · Hadoop Streaming · 1B samples per day*

- Built the full generative chain from scratch: item embedding → semantic ID → generative interest prediction → ranking features. It has three parts:
- **RQ-VAE quantization:** turned 512-dim item embeddings into a 4-level, 256-code hierarchical semantic ID (about 5.7M items). Ran 12 rounds, changing one thing at a time. Used layer normalization to pick codes, a diversity loss to fix dead codes, and embedding-level dedup (15.4M → 5.7M, removing 64% of duplicate samples). Code use reached over 90%, and semantic-neighbor lift hit 32.8x, a new best. We also found counter-intuitive facts: Adam collapsed the codebook, so Adagrad was needed.
- **Seq2seq prediction:** hand-wrote a ~1,280-line PyTorch Transformer (3+3 layers, beam search top-20) that models "the next interest" as autoregressive SID generation. Pruning invalid SID prefixes inside the beam cut invalid candidates from 1.7M to 7k. Replaced explode+shuffle SID translation with a map-only dictionary broadcast, making data prep 4.7× faster for about 1B samples a day.
- **Ranking integration and decision:** added three SID features (next, target, hist) to the CPL conversion model, with both discrete-match and continuous-similarity versions. After measuring the noise floor with AA retraining (±0.07pt), ran 8 ablation rounds and used a within-ad test on 1.01B impressions to make the call. The result was "flat", so we stopped the effort.
- **Method:** built a four-part SID quality framework (reconstruction fidelity, structure, semantic consistency, downstream impact, with a Simpson correction for lift). Stuck to a simple rule: measure the noise first, change one thing at a time, and check gates early. An upstream win is not always a business win — ending a direction cheaply was the most valuable result of this work.

**CTR prediction: systematic diagnosis and tuning (Weibo)**

*Stack: TensorFlow 1.x · incremental learning · 50M sparse vocabulary · 100M samples a day · hourly training chain · two GPUs*

- Model iteration had stalled (several structure changes landed within ±3bp); the goal was +100bp AUC. I rebuilt the whole loop around "measure first":
- Wrote a checkpoint-audit tool (parameter drift, Adagrad accumulator audit) and a group-mask ablation pipeline on a frozen model (216 feature slots × 18 semantic groups × 12 parallel chains). This gave the first full map of feature value: the top features carried 20% of the information, while 30% of groups did nothing.
- The accumulator audit showed sparse embeddings had a constant effective learning rate that never decayed, so long-tail features could not memorize. Ran a dose-response study over 5 orders of magnitude to find the best setting. One hyperparameter change gave +13.7bp AUC on full traffic (won in all 80 evaluation windows, confirmed over 27 days) — more than all earlier structure wins combined.
- Led the UPE prototype-representation module through 12 controlled versions (gate rewrites, a prototype library, vector gates; +2.9bp across 80 paired windows) and set a strict rule for incremental-chain experiments (cold-start alignment, paired windows, repeated checks at several time points).
- Used two checks — deleting features during training and masking them during serving — to show id-type features had no memory value. This allowed feature slimming (removed 6×50M embedding capacity with no accuracy loss) and a move to "periodic full retrain + incremental fine-tune".

**Near-line learning upgrade (Weibo)**

- Improved the ranking data and training codebase for better modularity and robustness, supporting parallel work across business lines.
- Joined the near-line learning upgrade, cutting data-to-model time from 4 hours to 1 hour.
- Worked on app deep-conversion models: merged several deep paths into one multi-task model with shared parameters, moved to ESMM+Transformer, and trained on the full sample space to match online serving.
- Designed dynamic negative sampling for ranking (sampling rate by campaign size plus dynamic loss weighting) so the model's prediction gap stayed stable.

**Likee recommendation diversity (BIGO)**

- Fixed the problem of too many similar videos in reranking: rule-based spreading by tags, slow-in/fast-out for trusted and untrusted interests, MMR/DPP using tags and video embeddings, and reinforcement learning for session-level diversity.
- Lifted user time by 8% and retention by 5%.

**New-retail store customer recommendation (Alibaba)**

- Covered about 500 brands and 200,000 smart stores; produced about 1B likely store customers a day from nearly 100B samples.
- Two stages: recall (rules, collaborative filtering) then rank (DNN, XGBoost). Supported marketing for 1,000+ stores, with over 50% becoming routine operations; cut average customer acquisition cost by 23%.

**Molecular property prediction (XtalPi)**

- Built a graph convolutional model (Graph CNN) over molecular topology, convolving over atom and bond information to learn representations for classification and regression.
- Kept the model order-invariant, giving better generalization than traditional machine learning models.

### Publications

- Deviation from the Maxwell-Cattaneo law: the role of the asymmetric interactions. **Huizhu Zhao**, Lei Wang. *Phys. Rev. E* **92**, 042136
- Heat-current correlation loss induced by finite-size effects in a one-dimensional nonlinear lattice. Lei Wang, Lubo Xu, **Huizhu Zhao**. *Phys. Rev. E* **91**, 012110

### Self Assessment

- A fast, self-directed learner. My physics background gave me a mechanism-first mindset: hypothesis → experiment → disproof → revision.
- Careful and responsible, able to work well under pressure and in changing situations.
- Positive and easy to work with, with a wide range of interests.
