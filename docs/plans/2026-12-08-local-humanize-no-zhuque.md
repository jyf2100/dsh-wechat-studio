# 方案 B：本地去 AI 味（不依赖朱雀）

- 日期：2026-12-08
- 状态：需求评审稿（待排期）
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

- 将 `detect.py`（及其依赖的规则数据，如内嵌词表）**vendor 进插件**：`skills/lieflat/scripts/detect.py`，随插件分发，用户零安装；
- 宿主机需有 `python3`（macOS 自带）；`detect.py --help` 实测接口为 `detect.py <file> --json [--max-hits N] [--candidates --out F]`，纯 stdlib。

## 5. 功能需求

### FR-1 本地检测入口

- 质检区新增「本地检测（离线）」按钮，与朱雀「一键检测」并列；无任何 Key/配置要求；
- 后端新增 RPC `localCheck/detect`：将文章正文（`numbered(article)` 的纯文本或逐段文本）写临时文件 → 调 `detect.py --json` → 解析结果；
- 检测期间复用现有 job 机制（`pipeline.start(articleId, 'localcheck', ...)`），按钮显示「正在检测…」。

### FR-2 检测结果映射到既有标红 UI

- `detect.py` JSON 输出的每条命中含**行号**；按行号→段落映射（与朱雀 `zhuque.js` 的文字比对映射同层实现），换算为 `block.check = { status:'flag', source:'local', level, score, rule }`；
- `level` 映射：A/B 级命中 → `'ai'`；F 级（超密度指纹）→ `'suspect'`；C 级整篇分布指标**不产生段落标记**，只进报告摘要；
- 标红卡片新增展示：命中的**规则名与例句**（如「翻案腔 ×2：『不是 A 而是 B』」），替代朱雀的置信度展示；
- 一段命中多条规则时合并为一张卡片，规则列表展示。

### FR-3 改写复用与 fixPlan 兼容

- `fixPlan`（article.js:346）增加对 `source === 'local'` 的挑选规则：`status==='flag'` 且跳过 `worse` / `fixes>=2` 不变；噪声跳过规则（`check.score < 0.6` 等）仅对朱雀段生效，本地段凡 A/B 级命中均入选；
- 「改这段」「一键处理 N 段」「退回上一版」代码路径零改动（`fix/fixAll/revert` 已按 blockId 工作）；
- 改写 system prompt 维持 `humanizer（lieflat 规则版）+ zhuque + 修正规则` 拼装；`fix()` 中的分数上下文行对本地段改为「本地检测命中：<规则列表>」。

### FR-4 检测报告存档与轮次

- 文章数据新增 `article.localCheck = { round, lastAt, summary: { aHits, bHits, fDensity, rules: [...] } }`，仿照 `article.zhuque = { round, lastAt }`；
- 质检区显示「第 N 轮」与前后对比（上一轮命中数 → 本轮），复刻朱雀的「再检测一轮 / X 段待复测」文案；
- 右栏质检完成度（article.js:285 `quality` 项）改为 `zhuque.round || localCheck.round` 任一即算。

### FR-5 设置项

- 设置 → 朱雀质检页改名「AI 味质检」，新增质检提供方选择：`默认朱雀 / 默认本地 / 两者都显示`（默认「两者都显示」）；
- 新增「detect.py 自检」：显示 vendored 脚本路径与 `python3 --version` 探测结果（复刻 `zhuque/test` 的连通测试交互）。

### FR-6 CLI 对齐

- `wechat-studio-cli` 的 `detect` 子命令增加 `--provider local`，与 UI 行为一致（当前只有朱雀路径）。

## 6. 边界与降级

| 场景 | 行为 |
|---|---|
| 宿主机无 `python3` | 本地检测按钮置灰，悬浮提示「需要 python3」；朱雀路径不受影响 |
| `detect.py` 运行报错（语料文件缺失等） | job 失败 toast 显示 stderr 前 500 字；不写任何 block.check |
| 空正文 | 按钮禁用（与朱雀一致） |
| 同一段同时被朱雀与本地标记 | 保留先到的标记，卡片角标注明来源（「朱雀 0.82」/「本地：翻案腔」）；再次检测覆盖同来源标记 |
| 改写后复测命中未清零 | 与朱雀同逻辑：`check.fixes >= 2` 后跳过一键处理，留给作者自己重说 |
| 临时文件 | 写入 `os.tmpdir()`，用后即删，不含 Key、不落盘持久 |

## 7. 验收标准

1. 全新环境（无朱雀 Key）：打开有正文的稿件 → 本地检测出标红卡片 → 「改这段」改写成功 → 「退回上一版」可退 → 「一键处理 N 段」整批可撤；
2. 同一篇文章先朱雀后本地（或反之），两次标记互不覆盖对方来源，UI 来源角标正确；
3. `quality` 质检完成度：仅跑本地检测即亮起；
4. vendored `detect.py` 对 lieflat 官方示例（`examples/agent-memory-case/`）的输出与上游脚本一致（md5 + 关键命中比对）；
5. 既有朱雀流程回归：Key 检测、单段改写、批量、退回全部不受影响（现有测试 + 手工路径）；
6. `npm test` 全绿；`detect` CLI 的 `--provider local` 输出与 UI 检测结论一致。

## 8. 工作量估计

| 项 | 内容 | 估计 |
|---|---|---|
| vendor detect.py | 拷贝 + 许可证核对（lieflat 商业授权提示）+ 自检 | 0.5h |
| FR-1/FR-4 后端 | `localCheck/detect` RPC、临时文件、job、article.localCheck 存取 | 2h |
| FR-2 映射 | 行号→段落映射、check 写入、卡片规则名渲染 | 2h |
| FR-3 兼容 | fixPlan 源感知、fix 上下文行 | 1h |
| FR-5/FR-6 | 设置项 + CLI | 1.5h |
| client 重建 | `pnpm build` + 安装到 profile + 手工回归 | 1h |
| **合计** | | **约 8h（1 人日）** |

## 9. 风险与回滚

- **detect.py 规则更新滞后**：vendor 版会与上游 skill 脱节 → 在 FR-5 自检里显示上游版本号，用户可手动替换 `skills/lieflat/scripts/detect.py`；
- **行号映射错位**：正文经 `toMarkdown` 清洗后行号可能漂移 → 映射实现须与 detect.py 的输入预处理对齐（检测输入直接用逐段拼接文本，跳过 Markdown 清洗，从根上避免漂移）；此为最高风险项，实现时先写映射单测；
- **商业授权**：lieflat 公开版用于产品集成需确认授权（skill 内置提示）→ 成稿台是开源项目、分发 detect.py 属再分发，需在 PR/发布说明中保留其 LICENSE 与出处声明，并在插件 README 标注；
- **回滚**：全部改动集中在新增 RPC + 质检区渲染分支，回滚 = revert 提交即可，`block.check.source==='local'` 的存量数据对旧版无副作用（旧 fixPlan 不挑它，等价于未标红）。
