# 方案 B：本地去 AI 味（不依赖朱雀）

- 日期：2026-12-08
- 状态：v2 修订稿 → **已实现**（2026-12-08，P0-1～6 全部落地；实现证据见 §11）
- 关联：`2026-11-18-zhuque-detection-clarity.md`（朱雀检测现状）、`~/.agents/skills/lieflat-less-ai-tone/`（lieflat 规则与 detect.py）
- 代码事实基线：v0.4.6（commit 2f6e94e，含 http 网关与自由模型名补丁）

## 1. 背景与问题

成稿台的「去 AI 味」环节目前与朱雀检测**焊死**：

- 后端 `block/fix`（单段改写，pipeline.js:253）**不依赖朱雀**——任意 block 均可改写，朱雀分数只是可选上下文；
- 但 UI 入口「改这段」只渲染在朱雀报告的标红卡片（`ws-note-actions`）上，`block/fix` 全客户端仅此一个调用点；
- 「一键处理」（`block/fix-all`）依赖 `fixPlan(article)`，而 `fixPlan` 只挑 `block.check.status === 'flag'` 的段——这个状态只有跑朱雀检测（`zhuque/detect`）才会写入；
- 朱雀检测需要配置 API Key（虽免费但属外部服务），且用户可能出于网络/隐私/离线考虑不使用外部检测。

结果：**不配朱雀 = 界面上没有任何入口触发去 AI 味改写**，即使后端能力完整存在。

## 2. 目标

1. 用户**不配置任何外部服务**即可在成稿台内完成「检测定位 → 逐段/批量改写 → 退回」全流程；
2. 检测定位改用 lieflat 的 `detect.py`（本地脚本，零 API 依赖），其规则基于 629 篇对照 + 270 对配对复测语料；
3. **复用既有交互**：标红卡片、「改这段」「一键处理 N 段」「退回上一版」等 UI 与数据流不变，降低实现与回归成本；
4. 朱雀作为可选提供方保留，二者可并存、可各自独立使用。

## 3. 非目标

- 不做语义层四项判读的自动化（同义重命名/衔接连环/结论冒号/高度同构三连需要模型判读，`detect.py --candidates` 只抽候选不下结论）。语义层交由改写模型的 humanizer skill（已替换为 lieflat 规则版）在改写时顺带处理；
- 不做比喻/拟人贴切度人审清单（lieflat 定义为人审区，模型共识不足）；
- 不改变朱雀检测的任何现有行为；
- 不引入新的外部依赖（`detect.py` 为纯 stdlib Python 脚本）。

## 4. 总体设计

引入「检测提供方」概念，检测入口从单一朱雀扩为：

```
质检区（文章编辑页右栏）
├─ AI 味检测 · 朱雀        ← 现状不变，需 Key
└─ AI 味检测 · 本地        ← 新增，跑 detect.py，无需任何 Key
```

两个提供方各自产出「段落标记」，写入同一套 `block.check` 数据结构，下游（改这段/一键处理/退回）完全复用。

### 4.1 检测脚本分发

- 将 `detect.py` **vendor 进插件**：`skills/lieflat/scripts/detect.py`，随插件分发，用户零安装；随附 `skills/lieflat/LICENSE.md`（CC BY-NC 4.0 全文）与出处声明，README 标注「检测组件仅供个人/非商业用途」；
- 脚本解析链（复用 `loadSkill` 的 override→BUNDLED 模式）：设置中的显式路径 → 用户数据目录 `skills/lieflat/scripts/detect.py`（可手动替换以跟上游）→ 插件内置 vendored 版；
- vendored 版加一处**本地补丁**：JSON 输出新增 `grades` 字段（规则名 → A/B/H/X/F 等级），供映射层过滤，不必在 JS 侧维护规则等级表；
- 宿主机需有 `python3`（macOS 自带）；`detect.py --help` 实测接口为 `detect.py <file> --json [--max-hits N] [--candidates --out F]`，纯 stdlib。

## 5. 功能需求

### FR-1 本地检测入口

- 质检区新增「本地检测（离线）」按钮，与朱雀「一键检测」并列；无任何 Key/配置要求；
- 后端新增 RPC `localCheck/detect`：将文章正文（`numbered(article)` 的纯文本或逐段文本）写临时文件 → 调 `detect.py --json` → 解析结果；
- 检测期间复用现有 job 机制（`pipeline.start(articleId, 'localcheck', ...)`），按钮显示「正在检测…」。

### FR-2 检测结果映射到既有标红 UI

- 检测输入为**一段一行**拼接的逐段文本（记录各块行号区间），`hits[*].line` 直接落入对应段落；heading/quote/code 块与 `isCheckable` 跳过逻辑对齐，行号不缩位；
- **X 级（已否决）规则一律过滤**（实测会带行号出现在 hits，不滤则大量误标红）；
- `level` 映射：**A/B 级命中 → `'ai'`**；**H 级（拟人化喻体，人审区）→ `'suspect'`**；**F 级（破折号/分号/引号，字符密度、无行号）与 C 级整篇分布指标不产生段落标记**，只进报告摘要；
- 本地段 `score` 语义：`'ai'` 固定 `0.99`、`'suspect'` 固定 `0.5`（另存规则明细）。该取值使 fixPlan 噪声带规则（`score < 0.6`）**无需改动即自然兼容**：本地 A/B 段入选一键处理，本地 suspect 段自动跳过、仅保留「改这段」；
- 本地 `block.check = { status:'flag', score, level, source:'local', round, fixes, worse, rules: [{name, grade, excerpt}] }`；
- 标红卡片新增展示：命中的**规则名与例句**（如「翻案腔 ×2：『不是 A 而是 B』」），替代朱雀的置信度展示；一段命中多条规则时合并为一张卡片，规则列表展示。
- 标红卡片新增展示：命中的**规则名与例句**（如「翻案腔 ×2：『不是 A 而是 B』」），替代朱雀的置信度展示；
- 一段命中多条规则时合并为一张卡片，规则列表展示。

### FR-3 改写复用与 fixPlan 兼容

- `fixPlan`（实为 article.js:361）挑选规则**零改动**：`status==='flag'`、跳过 `worse` / `fixes>=2` 不变；噪声带跳过因 FR-2 的 score 取值（0.99 / 0.5）对本地段自然生效；
- 「改这段」「一键处理 N 段」「退回上一版」代码路径零改动（`fix/fixAll/revert` 已按 blockId 工作）；app.jsx:1873 的噪声带文案对本地 suspect 段改为「人审区规则」提示；
- 改写 system prompt 维持 `humanizer（lieflat 规则版）+ zhuque + 修正规则` 拼装；`fix()` 中的分数上下文行对本地段改为「本地检测命中：<规则列表>」。

### FR-4 检测报告存档与轮次

- **复用 report.js `markBlocks`（report.js:147-189）而非另写平行函数**：加 `provider` 参数（`'zhuque'|'local'`）——round 计数分别取 `article.zhuque` / `article.localCheck`；落盘按**提供方**合并：block 已被另一提供方标红（`flag`）时**保留先到标记**，同提供方或 pass/null 才覆盖；pass 增记 `source`；
- 文章数据新增 `article.localCheck = { round, lastAt, flagged, passed, summary: { aHits, bHits, fDensity, rules: [...] } }`，仿照 `article.zhuque = { round, lastAt }`；
- 质检区显示「第 N 轮」与前后对比（上一轮命中数 → 本轮），复刻朱雀的「再检测一轮 / X 段待复测」文案；
- 右栏质检完成度（article.js:285 `quality` 项）与列表页 `checked` 徽标（article.js:347）均改为 `zhuque.round || localCheck.round` 任一即算。

### FR-5 设置项

- 设置 → 朱雀质检页改名「AI 味质检」，新增质检提供方选择：`默认朱雀 / 默认本地 / 两者都显示`（默认「两者都显示」）；
- 新增「detect.py 自检」（`localCheck/test` RPC）：显示脚本实际解析来源（设置覆盖 / 数据目录 / 内置）与路径、`python3 --version` 探测结果（复刻 `zhuque/test` 的连通测试交互）。

### FR-6 CLI 对齐

- `wechat-studio-cli` 的 `detect` 子命令增加 `--provider local`，与 UI 行为一致（当前只有朱雀路径）；本地路径复用 `detectionText(markdown, settings.fixedLines)` 同一文本构建（cli.js:669），避免固定文案混入检测。

## 6. 边界与降级

| 场景 | 行为 |
|---|---|
| 宿主机无 `python3` | 本地检测按钮置灰，悬浮提示「需要 python3」；朱雀路径不受影响 |
| 正文 < 500 汉字 | `detect.py` exit 1（stderr「汉字过少」）；返回友好提示，不写任何 block.check |
| `detect.py` 运行报错（语料文件缺失等） | job 失败 toast 显示 stderr 前 500 字；不写任何 block.check |
| 空正文 | 按钮禁用（与朱雀一致） |
| 同一段同时被朱雀与本地标记 | 保留先到的标记（按提供方合并，markBlocks 实现），卡片角标注明来源（「朱雀 0.82」/「本地：翻案腔」）；再次检测只覆盖同提供方标记 |
| 改写后复测命中未清零 | 与朱雀同逻辑：`check.fixes >= 2` 后跳过一键处理，留给作者自己重说 |
| 临时文件 | 写入 `os.tmpdir()`，用后即删，不含 Key、不落盘持久 |

## 7. 验收标准

1. 全新环境（无朱雀 Key）：打开有正文的稿件 → 本地检测出标红卡片 → 「改这段」改写成功 → 「退回上一版」可退 → 「一键处理 N 段」整批可撤；
2. 同一篇文章先朱雀后本地（或反之），两次标记互不覆盖对方来源，UI 来源角标正确；
3. `quality` 质检完成度：仅跑本地检测即亮起（含列表页 `checked`）；
4. vendored `detect.py` 对 lieflat 官方示例的输出与上游一致（**关键命中比对**；差异仅限本地补丁的 `grades` 字段）；
5. 既有朱雀流程回归：Key 检测、单段改写、批量、退回全部不受影响（现有测试 + 手工路径）；
6. `npm test` 全绿；`detect` CLI 的 `--provider local` 输出与 UI 检测结论一致；
7. X 级规则在任何情况下不产生段落标记；本地 suspect（H 级）段不出现在一键处理名单。

## 8. 工作量估计

| 项 | 内容 | 估计 |
|---|---|---|
| vendor detect.py | 拷贝 + 许可证核对（lieflat 商业授权提示）+ 自检 | 0.5h |
| FR-1/FR-4 后端 | `localCheck/detect` RPC、临时文件、job、article.localCheck 存取 | 2h |
| FR-2 映射 | 行号→段落映射、check 写入、卡片规则名渲染 | 2h |
| FR-3 兼容 | fixPlan 源感知、fix 上下文行 | 1h |
| FR-5/FR-6 | 设置项 + CLI | 1.5h |
| client 重建 | `pnpm build` + 安装到 profile + 手工回归 | 1h |
| markBlocks provider 参数化 | round 分源计数、按提供方合并、rules 透传 | 1h |
| **合计** | | **约 9.5h（1.2 人日）** |

## 9. 风险与回滚

- **detect.py 规则更新滞后**：vendor 版会与上游 skill 脱节 → 在 FR-5 自检里显示上游版本号，用户可手动替换 `skills/lieflat/scripts/detect.py`；
- **行号映射错位**：正文经 `toMarkdown` 清洗后行号可能漂移 → 映射实现须与 detect.py 的输入预处理对齐（检测输入直接用逐段拼接文本，跳过 Markdown 清洗，从根上避免漂移）；此为最高风险项，实现时先写映射单测；
- **商业授权**：lieflat 公开版用于产品集成需确认授权（skill 内置提示）→ 成稿台是开源项目、分发 detect.py 属再分发，需在 PR/发布说明中保留其 LICENSE 与出处声明，并在插件 README 标注；
- **回滚**：全部改动集中在新增 RPC + 质检区渲染分支，回滚 = revert 提交即可，`block.check.source==='local'` 的存量数据对旧版无副作用（旧 fixPlan 不挑它，等价于未标红）。

## 10. 评审记录（2026-12-08，对照 v0.4.6 代码 + detect.py 实测）

### 10.1 代码事实核对

| 计划断言 | 核对结果 |
|---|---|
| `block/fix` 不依赖朱雀（pipeline.js:253） | ✓ `fix()` 对任意 block 可用，分数行为条件拼接（pipeline.js:258） |
| `fixPlan` 只挑 `status==='flag'`（article.js:346） | ✓ 规则属实；行号实为 article.js:361 |
| `quality` 项（article.js:285） | ✓ |
| UI 入口仅朱雀卡片（`ws-note-actions`） | ✓ client/app.jsx:1863-1877 |
| humanizer 已替换 lieflat 规则版 | ✓ skills/humanizer.md |
| `detect.py --json` 命中含行号 | ✓ `hits[*].line`/`excerpt`，纯 stdlib |

### 10.2 必须先修订的规格缺口（P0）

1. **X 级（已否决）规则过滤**：X 规则（「这意味着」复述等 4 条）会**带行号**出现在 hits 里，且 JSON 输出不含等级字段——不滤则大量误标红（实测 12 段样例「这意味着」命中 10 行）。需在 vendored detect.py 的 JSON 里补 rule 等级（A/B/H/X/F），或 JS 侧维护规则等级表；验收第 4 条相应从 md5 比对改为关键命中比对。
2. **F 级无法映射段落**：F = CHAR_HITS（破折号/分号/引号），按字符密度计、**不走逐行命中**（detect.py 注释原文），无行号可映射。FR-2 的「F 级 → suspect 段落标记」按现输出实现不了，建议 F 并入报告摘要（同 C 级处理）。
3. **H 级未定义**：拟人化喻体有行号命中，lieflat 定义为人审区（emit "人审区（默认保留）"）。建议 → `'suspect'` 且 score 定为 0.5（噪声带规则自动跳过一键处理、保留「改这段」），或明确排除，需补一句。
4. **本地 score 语义缺失**：score 被 4 处消费——fixPlan 噪声带、fixGroups 排序权重（article.js:399）、worse 判定 `heavier`（report.js:179）、UI 噪声带文案（app.jsx:1873）。不定义则「退回提示」与分组排序静默降级。建议：`'ai'` 固定 0.99、`'suspect'` 固定 0.5，另存 hits 计数供卡片展示。
5. **复用 markBlocks 而非另写平行函数**：block.check 落盘、worse/fixes/pass/unmatched、article.zhuque 写入全部在 report.js `markBlocks`（report.js:147-189），硬编码 zhuque round 且无条件覆盖全量段落。「双来源并存、再次检测只覆盖同来源」须给 markBlocks 加 provider 参数 + 按 source 合并模式，`article.localCheck` 由它一并写入；FR-4 应补「report.js 改造」条目。
6. **授权升级为 P0**：repo LICENSE 为 MIT（可商用），lieflat 为 **CC BY-NC 4.0**（README.en.md:58）。把 detect.py vendor 进 MIT 插件属 NC 版权料再分发，比第 9 节「保留 LICENSE 与出处声明」更重。备选：不 vendor，运行时从用户已装的 lieflat skill 目录解析 detect.py（skillsDir 机制现成，host.js:3029），「零安装」目标相应降级。**需拍板。**

### 10.3 建议修订（P1）

- 边界表补一行：正文 **< 500 汉字**时 detect.py exit 1（stderr「汉字过少」），按钮可点但返回友好提示、不写标记——现表只覆盖「空正文」。
- FR-4 补 summarize 的 `checked` 字段（article.js:347 `Boolean(article.zhuque?.round)`），否则列表页「已质检」徽标只认朱雀。
- 锚点更正：fixPlan 实为 article.js:361。
- 映射输入建议**一段一行**拼接并记录各块行号区间：实测无空行整篇会被 detect.py 算 1 段（blank-line 分块）；heading/quote/code 的 kind 分类需与 `isCheckable` 跳过对齐，保持行号不缩位。
- vendor 路径建议 `vendor/lieflat/`（repo 已有 `vendor/*-LICENSES.md` 惯例）而非 `skills/lieflat/scripts/`。
- FR-6 补：CLI 本地检测须复用 `detectionText(markdown, settings.fixedLines)`（cli.js:669）同一文本构建，避免固定文案混入检测。
- FR-3 的 source 感知清单补 app.jsx:1873（UI 噪声带文案条件同样耦合 `check.source`）。

### 10.4 结论

方案方向成立、后端能力复用判断正确，可排期。落实 P0-1～5 后估计约 9.5h（+1.5h：markBlocks 参数化、映射单测、X/F/H 处理）；P0-6 授权路线需拍板后定稿。

> 2026-12-08 定稿：P0-1～5 全部采纳并已写入上文 FR/边界/验收；P0-6 按「vendor + LICENSE 随附 + NC 用途标注」执行（见 §4.1）。

## 11. 实现记录（2026-12-08）

按 §10 修订后实现，全部验收口径对应如下：

| 项 | 落点 |
|---|---|
| vendor detect.py + grades 补丁 | `skills/lieflat/scripts/detect.py`（与上游逐字一致，仅多 `grades` 字段）+ `LICENSE.md` + `README.md`（出处/版本/NC 标注） |
| 解析链 | `resolveDetectScript`（设置路径 → 数据目录覆盖 → 内置），`localCheck/test` 自检显示来源 |
| 检测映射 | `src/localcheck.js`：一段一行 + 行号区间；X/F 过滤、H→suspect、A/B→ai；syn 按 B 级；grades 缺失按规则名兜底 |
| markBlocks 参数化 | report.js 加 `provider`：local 落 `article.localCheck`，按提供方保留先到标记，rules 透传 |
| localCheck job / RPC | pipeline.js `localCheck`（kind `localcheck`）+ host.js `localCheck/detect`、`localCheck/test` |
| score 语义 | ai=0.99 / suspect=0.5（`LOCAL_SCORES`），fixPlan 零改动自然兼容 |
| UI | 质检区双提供方（设置可选 朱雀/本地/两者），本地卡片规则名 ×N + 例句，来源角标「本地 AI 味 / 本地 · 人审区」，设置页改名「AI 味质检」+ 提供方选择 + 脚本路径 + 自检 |
| CLI | `detect --provider local`，与 UI 同文本构建（fixedLines 排除） |
| readiness/checked | `zhuque.round || localCheck.round`（右栏 + 列表 + 排版门控） |

验收结果：`npm test` 996 项中 991 通过，4 项失败为 Gemini/OpenAI 封面设置的存量失败（stash 验证与本次改动无关）；新增 `test/localcheck.test.js` 7 项全绿。CLI 实测：>500 汉字样文标红 4 段（A 级 4 / B 级 3），X 级零出现；<500 汉字返回友好提示；`--provider zhuque` 路径行为不变。client 已重建（dist/client.js + antigravity/studio-app.html）。
