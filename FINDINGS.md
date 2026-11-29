# specgate 匹配层证伪实验结论

## 实验设计
证伪假设：若匹配层可靠，则「代码里不存在的需求」应全部判 uncovered；
且「代码里存在的需求」应不因措辞长短而改变判定。

## 实测结果（specgate v0.1.7，Node 26）

| # | 探测 | 期望 | 实际 | 结论 |
|---|---|---|---|---|
| 1 | 实现只有 CSV，需求写 PDF | uncovered | **inferred**，证据指向同一文件同一行 | ❌ 假阳性 |
| 2 | 同上，XLSX | uncovered | **inferred** | ❌ 假阳性 |
| 3 | 无 currency 过滤器，需求写 currency filter | uncovered | **untested** | ❌ 假阳性 |
| 4 | tag 碰撞：changelog 里 `AC-1 fixed in v2` | 非 covered | **covered，score 100** | ❌ 最严重 |
| 5 | 中文规格「用户可以将发票导出为CSV」 | inferred | **uncovered，score 0** | ❌ 假阴性 |
| 6 | 同义不同词：invoices/billing | inferred | inferred cov=0.667 | ⚠️ 蒙对 |
| 7 | monorepo：apps/web 的需求 | 不跨 app | 证据来自 **apps/api/routes.js** | ❌ 串味 |
| 8 | 措辞长度敏感 | 判定不变 | 加1词→0.75；加2词→0.60；加3词→**0 丢弃** | ❌ 与目标相反 |

## 根因
1. `matcher.js` 用 `termCoverage = 命中数/关键词数`，阈值 `cov < 0.6` 丢弃。
   命中数由代码决定（固定），分母由**用户措辞**决定 → 需求写得越详细越容易被丢弃。
   0.6 是悬崖式阈值，不连续。
2. `tokenize` 不做中文分词，「用户可以将发票导出为CSV」被当成**单个 token**，
   永远匹配不到任何代码 → 中文规格全灭。
3. `export` 同时是 ES module 关键字和常见需求词，源文件侧免费命中。
4. tagged 层级不看证据内容，只看 id 是否出现 → 任意注释/changelog 里的
   `AC-N` 都能拿满分（score 100）。
5. 没有 scope 概念，仓库根扫描 → monorepo 跨 app 串味。

## 结论
**方案（确定性词面覆盖率）本身有问题，不是实现细节。**
词面匹配无法区分「CSV」和「PDF」——区别只在被丢弃的那一个词上。
判定结果由措辞长度决定，而非代码状态决定，工具的核心承诺（确定性）
虽然成立（可复现），但**确定地给出错误答案**。

可修的部分：中文分词、tag 碰撞校验、scope 隔离、阈值软化。
不可修的部分：**词面匹配无法承载语义判定**——这是范式问题，不是工程问题。

## 竞品对照
- Fission-AI/OpenSpec `openspec-verify-change`：覆盖 Requirement Implementation
  Mapping / Scenario Coverage / Spec Coverage，但依靠 agent 读代码做语义判断。
- awslabs/duvet、sphinx-needs、doorstop：都是「需求↔测试」双向追溯，
  同样停留在词面/ID 层。
- arXiv 2610.07534 EPIC Framework、vishalmysore/zeespec：走**规则化 spec 质量评分**
  （Completeness/Correctness/Coherence），不猜代码覆盖率。

→ 词面覆盖率这条夹缝已无空间；方向应转向规则化 spec 质量评分。
