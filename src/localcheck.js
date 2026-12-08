// 本地 AI 味检测提供方：跑内置的 lieflat detect.py（纯 stdlib Python，零 API 依赖），
// 把规则命中按行号对回文章段落，产出与朱雀同构的 segments 交给 markBlocks 落盘。
// 检测输入是「一段一行（块内换行保留）+ 块间空行」的逐段文本：hits[].line 是物理行号，
// syn_hits[].line 是块首行号，两者都能落回块的行号区间，从根上避免 Markdown 清洗造成的漂移。
import { execFile } from 'node:child_process'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isCheckable, plainOf } from './article.js'
import { LIEFLAT_DETECT_SCRIPT } from './ai.js'

const PYTHON = 'python3'
const TIMEOUT = 60_000
const MAX_BUFFER = 16 * 1024 * 1024

// 本地段的分数语义：score 被 fixPlan 噪声带、分组排序、退回判定、UI 文案四处消费。
// 'ai' 固定 0.99（入选一键处理），'suspect' 固定 0.5（落噪声带，自动跳过一键处理、保留「改这段」）。
export const LOCAL_SCORES = { ai: 0.99, suspect: 0.5 }

/** 规则等级 → 段落结论。X/F 级与未带等级的 char_density 不产生段落标记，只进摘要。 */
const LEVEL_OF_GRADE = { A: 'ai', B: 'ai', H: 'suspect' }

/**
 * 解析 detect.py 的实际生效路径：设置里的显式路径 → 用户数据目录的覆盖副本 → 插件内置版。
 * @param {{overrideDir?: string, configured?: string}} [options] - overrideDir 为数据目录 skills/，configured 为设置里存的路径。
 * @returns {Promise<{path: string, origin: 'settings'|'user'|'bundled'}>} 脚本路径与来源。
 */
export async function resolveDetectScript({ overrideDir, configured } = {}) {
  const candidates = [
    { path: typeof configured === 'string' && configured.trim() ? configured.trim() : null, origin: 'settings' },
    { path: overrideDir ? join(overrideDir, 'lieflat', 'scripts', 'detect.py') : null, origin: 'user' },
    { path: LIEFLAT_DETECT_SCRIPT, origin: 'bundled' },
  ].filter(item => item.path)
  for (const item of candidates) {
    try {
      await stat(item.path)
      return item
    } catch (err) {
      if (err.code !== 'ENOENT') throw err
    }
  }
  throw Object.assign(new Error('找不到本地检测脚本 detect.py，请在设置里指定路径或重新安装插件。'), { status: 500 })
}

function run(bin, args, { timeout = 10_000 } = {}) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { timeout, maxBuffer: MAX_BUFFER }, (err, stdout, stderr) => {
      if (err) {
        err.stderr = String(stderr ?? '')
        err.stdout = String(stdout ?? '')
        reject(err)
      } else resolve(String(stdout ?? ''))
    })
  })
}

/** python3 探测，返回版本号；没有 python3 返回 null。 */
export async function probePython3() {
  try {
    const out = await run(PYTHON, ['--version'])
    const match = out.match(/Python\s+(\S+)/)
    return match ? match[1] : out.trim() || null
  } catch {
    return null
  }
}

/**
 * detect.py 自检：脚本解析来源 + python3 版本，供设置页「本地检测自检」显示。
 * @param {{overrideDir?: string, configured?: string}} [options] - 同 resolveDetectScript。
 * @returns {Promise<{ok: boolean, python3: string|null, script: string|null, origin: string|null, error: string|null}>} 自检结果。
 */
export async function testLocalCheck(options = {}) {
  const python3 = await probePython3()
  let script = null
  let origin = null
  let error = null
  try {
    const resolved = await resolveDetectScript(options)
    script = resolved.path
    origin = resolved.origin
  } catch (err) {
    error = err.message
  }
  return { ok: Boolean(python3 && script), python3, script, origin, error }
}

/**
 * 构建检测输入：可检测段取 plainOf 纯文字（块内换行保留、块内空行压掉），不可检测段占空行，
 * 块与块之间隔一个空行。返回拼好的文本与每块的行号区间（1 起，闭区间）。
 * @param {object} article - 文章。
 * @returns {{text: string, spans: Array<{start: number, end: number}>}} 检测输入与行号区间。
 */
export function buildDetectionLines(article) {
  const contents = article.blocks.map(block => (isCheckable(block.text) ? plainOf(block.text) : '').replace(/\n\s*\n/g, '\n').replace(/^\n+|\n+$/g, ''))
  const spans = []
  const lines = []
  contents.forEach((content, index) => {
    const blockLines = content ? content.split('\n') : []
    spans[index] = { start: lines.length + 1, end: lines.length + blockLines.length }
    lines.push(...blockLines)
    if (index < contents.length - 1) lines.push('')
  })
  return { text: lines.join('\n'), spans }
}

function blockAtLine(spans, line) {
  for (let index = 0; index < spans.length; index += 1) {
    const { start, end } = spans[index]
    if (line >= start && line <= end) return index
    if (start > line) break
  }
  return -1
}

/**
 * 把 detect.py 的 JSON 结果映射成 markBlocks 要的 segments 与报告摘要。
 * 等级来源：JSON 的 grades 字段（vendored 补丁）；缺失时退化为按规则名过滤「(已否决)」。
 * @param {object} report - detect.py --json 的输出。
 * @param {Array<{start: number, end: number}>} spans - 每块的行号区间。
 * @returns {{segments: Array<{block: number, score: number, level: string, rules: Array}>, summary: object}} 段结论与摘要。
 */
export function mapLocalHits(report, spans) {
  const grades = report && typeof report.grades === 'object' && report.grades ? report.grades : null
  const gradeOf = name => {
    if (grades?.[name]) return grades[name]
    return String(name).includes('(已否决)') ? 'X' : 'A'
  }
  const blocks = new Map()
  const ruleCounts = new Map()
  let aHits = 0
  let bHits = 0
  const addRule = (blockIndex, name, excerpt) => {
    const grade = gradeOf(name)
    const level = LEVEL_OF_GRADE[grade]
    ruleCounts.set(name, (ruleCounts.get(name) ?? 0) + 1)
    if (grade === 'A') aHits += 1
    if (grade === 'B') bHits += 1
    if (!level) return
    if (!blocks.has(blockIndex)) blocks.set(blockIndex, { ai: [], suspect: [] })
    const bucket = blocks.get(blockIndex)[level]
    const existing = bucket.find(rule => rule.name === name)
    if (existing) {
      existing.count += 1
      return
    }
    bucket.push({ name, grade, count: 1, excerpt })
  }
  const hits = report?.hits ?? {}
  for (const [name, rows] of Object.entries(hits)) {
    // X（已否决）/F（字符密度）级不产生段落标记；F 本就不在 hits 里，这里滤掉 X
    if (!LEVEL_OF_GRADE[gradeOf(name)]) continue
    for (const row of rows ?? []) {
      const index = blockAtLine(spans, Number(row?.line))
      if (index === -1) continue
      addRule(index, name, String(row?.excerpt ?? '').slice(0, 60))
    }
  }
  for (const row of report?.syn_hits ?? []) {
    const index = blockAtLine(spans, Number(row?.line))
    if (index === -1) continue
    addRule(index, '同义词轮换', String(row?.excerpt ?? '').slice(0, 60))
  }
  const segments = []
  for (const [index, { ai, suspect }] of blocks) {
    if (ai.length) segments.push({ block: index + 1, score: LOCAL_SCORES.ai, level: 'ai', rules: ai })
    if (suspect.length) segments.push({ block: index + 1, score: LOCAL_SCORES.suspect, level: 'suspect', rules: suspect })
  }
  const summary = {
    aHits,
    bHits,
    fDensity: report?.char_density ?? null,
    rules: [...ruleCounts].map(([name, count]) => ({ name, grade: gradeOf(name), count })).sort((x, y) => y.count - x.count),
    structure: report?.structure ?? null,
  }
  return { segments, summary }
}

/**
 * 对一篇文章跑一轮本地检测：正文写临时文件 → python3 detect.py --json → 映射回段落。
 * 临时文件用后即删，不含任何密钥。
 * @param {object} article - 文章。
 * @param {{script?: string, overrideDir?: string}} [options] - script 为设置里的显式路径；overrideDir 为数据目录 skills/（用户覆盖副本）。
 * @returns {Promise<{segments: Array, summary: object, script: string, origin: string}>} 检测结果。
 */
export async function runLocalCheck(article, { script, overrideDir } = {}) {
  const { text, spans } = buildDetectionLines(article)
  if (!text.trim()) throw Object.assign(new Error('这篇文章还没有可以检测的正文段落。'), { status: 400 })
  const resolved = await resolveDetectScript({ overrideDir, configured: script })
  const python3 = await probePython3()
  if (!python3) throw Object.assign(new Error('宿主机没有 python3，本地检测跑不了；朱雀检测不受影响。'), { status: 400 })
  const dir = await mkdtemp(join(tmpdir(), 'wechat-studio-local-'))
  const file = join(dir, 'article.txt')
  await writeFile(file, text, 'utf8')
  try {
    let stdout
    try {
      stdout = await run(PYTHON, [resolved.path, file, '--json'], { timeout: TIMEOUT })
    } catch (err) {
      const stderr = String(err.stderr ?? '').trim()
      if (stderr.includes('汉字过少')) throw Object.assign(new Error('正文汉字少于 500 字，本地检测没有意义；写长一点再测。'), { status: 422 })
      throw Object.assign(new Error(`本地检测脚本报错：${stderr.slice(0, 500) || err.message}`), { status: 500 })
    }
    let report
    try {
      report = JSON.parse(stdout)
    } catch {
      throw Object.assign(new Error('本地检测脚本输出不是 JSON，可能是脚本版本不匹配；可在设置里换成官方原版路径重试。'), { status: 500 })
    }
    const mapped = mapLocalHits(report, spans)
    return { ...mapped, script: resolved.path, origin: resolved.origin }
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
