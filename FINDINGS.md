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

## v0.2.0 复测（2026-12-07，Node 26）

| # | 探测 | 期望 | v0.2.0 实际 | 结论 |
|---|---|---|---|---|
| 1 | 实现只有 CSV，需求写 PDF | uncovered | **uncovered** | ✅ 已修 |
| 2 | 同上，XLSX | uncovered | **uncovered** | ✅ 已修 |
| 3 | 无 currency 过滤器 | uncovered | **uncovered** | ✅ 已修 |
| 4 | tag 碰撞 | 非 covered | covered | ❌ 仍开放 |
| 5 | 中文规格 | inferred | uncovered | ❌ 仍开放 |
| 6 | 同义不同词 | inferred | uncovered | ❌ 仍开放 |
| 7 | monorepo 串味 | 证据在 apps/web | **untested，证据 apps/web/src/list.js** | ✅ 已修 |
| 8 | 措辞长度敏感 | 判定不变 | **四次判定一致（均 uncovered）** | ✅ 已修 |

### 修了什么，为什么这次没走回头路

1. **格式冲突否决**（探针 1/2/8）：需求点名 PDF、文件只产出 CSV 时，该文件不再是证据。
   这条规则只会**否决**证据、不会新增证据，所以不可能引入假阳性——这是它与
   「提高召回」类改动的根本区别。格式词表刻意窄（`FORMAT_TERMS`）：`json`/`html`/`xml`
   在日常代码里遍地都是，纳入就会误杀好证据。需求没点名格式、或点名两种
   （「as CSV or PDF」）时，规则不生效。
2. **scope 隔离**（探针 7）：证据必须与规格同项目（`apps/web/SPEC.md` 的证据不能来自
   `apps/api`）。工具本来就按 scope 区分 `AC-1` 属于哪个项目，匹配层却不管，等于自相矛盾。
   规格所在项目没有代码时才回落到全仓库，避免共享包场景的假阴性。
   另外，规格点名自己的项目（「the web app」）时，项目名只对该项目内的文件生效，
   不能替别处的代码背书。
3. **单复数归一**：`invoices` ↔ `invoice`，「lists invoices」能匹配上 `listInvoices`。

### 过程中撞到并修掉的一个新假阳性（重要）

单复数归一让 `requests` → `request`，而 `request` 在弱词表里，于是「the user requests
an export」只剩 1 个关键词，覆盖率变成 1/1 = 1.0 → 任何含 `export` 的文件都算命中，
把 gherkin 示例里「存储后端不可用」的场景判成了 inferred（基线 38% → 56%）。

修法：**一个短语去掉弱词后不足 2 个关键词时，弱词要留在分母里**。
这只会让匹配更严（分母变大、命中门槛变高），不会更松。
四个示例基线因此保持 80% / 67% / 38% / 0% 不变，测试从 189 增至 200 全绿。

### 仍然不修的三个，以及为什么

- **探针 4（tag 碰撞）**：要修就得看 tag 所在文件的性质与上下文，等于把 tagged 层级
  从「显式标记即 covered」改成「显式标记且上下文自洽才 covered」——这与 README 已文档化的
  契约冲突，也会带来假阴性。tagged 层级的契约保持不变，格式规则也不去推翻它。
- **探针 5（中文）**：中文与英文标识符之间是语言屏障，词面方法原理上不可解。
  已实测：CJK bigram 分词覆盖率 0.000 → 0.300，达不到 0.6 阈值，用户可见收益为 0；
  子串包含方案对真匹配与 PDF/XLSX 变体同为 1.000，无法区分真假。
- **探针 6（同义词）**：invoices/billing 这类差异同样只在语义层，词面不可解。

结论不变：**词面匹配不能承载语义判定**。质量模式（规则化 spec 质量评分）是主航道，
匹配层这三条规则的作用是让覆盖率数字**不说谎**，而不是让它更聪明。
