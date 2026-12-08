import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createArticle, fixPlan } from '../src/article.js'
import { buildDetectionLines, mapLocalHits, resolveDetectScript, LOCAL_SCORES } from '../src/localcheck.js'
import { markBlocks } from '../src/report.js'

const MD = `---
slug: demo
---

# 标题在这里

然而，这一段有句首连接词，写得足够长才会参加检测，所以这里多写几个字凑够二十个字。

## 小节

\`\`\`bash
echo one

echo two
\`\`\`

第二段同样要够长，这意味着这个词按上游实测不该标红，太短的段落不参加质检流程。

- 列表一
- 列表二
`

const REPORT = {
  meta: { 篇数: 1, 万汉字: 0.22, 段数: 1, 小标题数: 1 },
  density: { 句首连接词: 0.9, '「这意味着」复述(已否决)': 4.5 },
  char_density: { 破折号: 0.0, 分号: 4.5, 引号: 0.0 },
  hits: {
    句首连接词: [{ file: 'a.txt', line: 1, excerpt: '然而，' }],
    '「这意味着」复述(已否决)': [{ file: 'a.txt', line: 5, excerpt: '这意味着' }],
    分号: [],
  },
  syn_hits: [{ file: 'a.txt', line: 1, excerpt: '提升／增强', context: '……' }],
  grades: {
    句首连接词: 'A',
    '「这意味着」复述(已否决)': 'X',
    破折号: 'F',
    同义词轮换: 'B',
  },
  structure: { 句长CV: 0.33 },
}

test('buildDetectionLines：一段一块、空行分隔、行号区间对得上块', () => {
  const article = createArticle({ markdown: MD })
  const { text, spans } = buildDetectionLines(article)
  const lines = text.split('\n')
  // createArticle 把首个 # 标题提为 title；块序：第一段(0) / 小节标题(1) / 代码块(2) / 第二段(3) / 列表(4)
  assert.equal(article.blocks.length, 5)
  assert.match(lines[spans[0].start - 1], /句首连接词/)
  assert.equal(spans[2].end < spans[2].start, true, '代码块不可检测，占空行、区间为空')
  assert.equal(lines[spans[2].start - 1], '', '围栏行不进检测文本')
  assert.match(lines[spans[3].start - 1], /这意味着/)
  assert.equal(spans[4].end < spans[4].start, true, '过短的列表不可检测')
  // 每块区间不重叠且首行号递增
  for (let i = 1; i < spans.length; i += 1) {
    assert.ok(spans[i].start > spans[i - 1].start, `第 ${i} 块起点应晚于前一块`)
  }
  assert.equal(spans.at(-1).end, lines.length)
})

test('mapLocalHits：A/B 进段落，X/F 不产生标记，syn 按 B 级计，规则合并到卡片', () => {
  const article = createArticle({ markdown: MD })
  const { text, spans } = buildDetectionLines(article)
  assert.equal(text.split('\n')[4].includes('这意味着'), true)
  const { segments, summary } = mapLocalHits(REPORT, spans)
  const first = segments.find(seg => seg.block === 1)
  assert.ok(first, '第一段应有结论')
  assert.equal(first.level, 'ai')
  assert.equal(first.score, LOCAL_SCORES.ai)
  assert.deepEqual(first.rules.map(rule => rule.name).sort(), ['句首连接词', '同义词轮换'])
  // X 级不落段、不进 A/B 计数
  assert.equal(segments.some(seg => seg.rules.some(rule => rule.name.includes('已否决'))), false)
  assert.equal(segments.some(seg => seg.block === 4), false, '只命中已否决规则的段不产生结论')
  assert.equal(summary.aHits, 1)
  assert.equal(summary.bHits, 1)
  assert.equal(summary.fDensity.分号, 4.5)
  assert.ok(summary.rules.some(rule => rule.name === '句首连接词' && rule.count === 1))
})

test('mapLocalHits：grades 缺失时按规则名过滤已否决规则（兼容上游原版脚本）', () => {
  const article = createArticle({ markdown: MD })
  const { spans } = buildDetectionLines(article)
  const { segments, summary } = mapLocalHits({ ...REPORT, grades: undefined }, spans)
  const first = segments.find(seg => seg.block === 1)
  assert.equal(first.level, 'ai')
  assert.equal(first.rules.some(rule => rule.name.includes('已否决')), false)
  // 兜底把 syn（B 级）也按 A 计数——原版脚本没有 grades 字段时的近似行为
  assert.equal(summary.aHits, 2)
})

test('markBlocks：本地段 score 语义让 fixPlan 兼容——A/B 入一键处理，H 级落噪声带', () => {
  const article = createArticle({ markdown: MD })
  const checkable = article.blocks.map((block, index) => ({ block, index })).filter(({ block }) => block.check === null && block.text.length > 40)
  const target = checkable[0]
  target.block.check = { status: 'flag', score: LOCAL_SCORES.ai, level: 'ai', source: 'local', round: 1, fixes: 0, worse: false, rules: [{ name: '句首连接词', grade: 'A', count: 1, excerpt: '然而，' }] }
  const suspect = checkable[1]
  if (suspect) {
    suspect.block.check = { status: 'flag', score: LOCAL_SCORES.suspect, level: 'suspect', source: 'local', round: 1, fixes: 0, worse: false, rules: [{ name: '拟人化喻体', grade: 'H', count: 1, excerpt: '像一位导师' }] }
  }
  const plan = fixPlan(article)
  assert.ok(plan.picked.includes(target.index), '本地 A 级段应入选一键处理')
  if (suspect) assert.equal(plan.picked.includes(suspect.index), false, '本地 suspect 段应被噪声带规则跳过')
})

test('markBlocks：local 落盘到 article.localCheck，rules 透传到 check，轮次独立计数', () => {
  const article = createArticle({ markdown: MD })
  const { text, spans } = buildDetectionLines(article)
  const { segments, summary } = mapLocalHits(REPORT, spans)
  const result = markBlocks(article, { segments, summary }, 'local')
  assert.equal(result.flagged, 1)
  assert.equal(article.localCheck.round, 1)
  assert.equal(article.localCheck.summary.aHits, 1)
  assert.equal(article.zhuque?.round ?? 0, 0, '本地检测不得污染朱雀轮次')
  const flagged = article.blocks.find(block => block.check?.status === 'flag')
  assert.equal(flagged.check.source, 'local')
  assert.equal(flagged.check.score, LOCAL_SCORES.ai)
  assert.deepEqual(flagged.check.rules.map(rule => rule.name).sort(), ['句首连接词', '同义词轮换'])

  // 再跑一轮本地：轮次 +1，同提供方覆盖
  const again = markBlocks(article, { segments: [], summary }, 'local')
  assert.equal(again.flagged, 0)
  assert.equal(article.localCheck.round, 2)
  assert.equal(article.blocks.find(block => block.check?.status === 'flag'), undefined)
})

test('markBlocks：双提供方并存——先到的外来标记保留，再次检测只覆盖同提供方', () => {
  const article = createArticle({ markdown: MD })
  const { text, spans } = buildDetectionLines(article)
  const { segments, summary } = mapLocalHits(REPORT, spans)
  markBlocks(article, { segments, summary }, 'local')
  const localFlag = article.blocks.findIndex(block => block.check?.status === 'flag')
  assert.ok(localFlag >= 0)

  // 朱雀对同一段给出不同结论：保留先到的本地标记
  const kept = markBlocks(article, { segments: [{ block: localFlag + 1, score: 0.99 }], overall: { human: 90, suspect: 10, ai: 0 } }, 'api')
  assert.equal(kept.kept, 1)
  assert.equal(article.blocks[localFlag].check.source, 'local', '本地标记未被朱雀覆盖')
  assert.equal(article.blocks[localFlag].check.status, 'flag')
  assert.equal(article.zhuque.round, 1, '朱雀轮次独立于本地')

  // 朱雀对其它段标记：正常落盘
  const other = markBlocks(article, { segments: [{ block: 4, score: 0.99 }], overall: { human: 90, suspect: 10, ai: 0 } }, 'api')
  assert.equal(other.flagged, 1)
  assert.equal(article.blocks[localFlag].check.source, 'local', '外来标记依然保留')
  // 本地再检测：朱雀标记保留、本地段恢复本轮结论
  const back = markBlocks(article, { segments, summary }, 'local')
  assert.equal(back.kept, 1)
  assert.equal(article.blocks[localFlag].check.source, 'local')
  assert.equal(article.localCheck.round, 2)
})

test('resolveDetectScript：设置覆盖优先，其次是数据目录覆盖，最后是内置脚本；配置路径缺失时静默回落', async () => {
  const bundled = await resolveDetectScript({})
  assert.equal(bundled.origin, 'bundled')
  assert.match(bundled.path, /skills\/lieflat\/scripts\/detect\.py$/)
  // 配置的路径真实存在 → 原样采用
  const settings = await resolveDetectScript({ configured: '/tmp/detect-sample.txt' })
  assert.equal(settings.origin, 'settings')
  assert.equal(settings.path, '/tmp/detect-sample.txt')
  // 配置的路径不存在（文件被删/换机）→ 回落内置，自检页会显示实际来源
  const fallback = await resolveDetectScript({ configured: '/tmp/whatever/detect.py' })
  assert.equal(fallback.origin, 'bundled')
  const dir = mkdtempSync(join(tmpdir(), 'lieflat-test-'))
  mkdirSync(join(dir, 'lieflat', 'scripts'), { recursive: true })
  copyFileSync(bundled.path, join(dir, 'lieflat', 'scripts', 'detect.py'))
  const user = await resolveDetectScript({ overrideDir: dir })
  assert.equal(user.origin, 'user')
  // 数据目录里没有 lieflat 时回落内置
  const noLieflat = await resolveDetectScript({ overrideDir: '/tmp' })
  assert.equal(noLieflat.origin, 'bundled')
})
