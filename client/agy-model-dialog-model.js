// Antigravity 模型弹窗的纯视图模型：订阅模型按「系列 × 思考档位」归组、元素周期表印章、引擎状态与直连表单校验。
// 不依赖 React 或浏览器 DOM，供单测直接验证。
import { formatProviderDisplay } from './model-dialog-model.js'

export const AGY_API_PRESETS = [
  { id: 'gemini', label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-pro' },
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'anthropic/claude-sonnet-4' },
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o' },
]

const LEVEL_RANK = { minimal: 0, low: 1, medium: 2, high: 3, xhigh: 4, max: 5 }

// agy 的模型系列常以化学元素命名（Neon / Carbon / Hydrogen），印章做成周期表格子
const ELEMENTS = {
  hydrogen: [1, 'H'], helium: [2, 'He'], lithium: [3, 'Li'], beryllium: [4, 'Be'], boron: [5, 'B'],
  carbon: [6, 'C'], nitrogen: [7, 'N'], oxygen: [8, 'O'], fluorine: [9, 'F'], neon: [10, 'Ne'],
  sodium: [11, 'Na'], magnesium: [12, 'Mg'], aluminum: [13, 'Al'], aluminium: [13, 'Al'], silicon: [14, 'Si'],
  phosphorus: [15, 'P'], sulfur: [16, 'S'], chlorine: [17, 'Cl'], argon: [18, 'Ar'], potassium: [19, 'K'],
  calcium: [20, 'Ca'], titanium: [22, 'Ti'], iron: [26, 'Fe'], cobalt: [27, 'Co'], nickel: [28, 'Ni'],
  copper: [29, 'Cu'], zinc: [30, 'Zn'], krypton: [36, 'Kr'], silver: [47, 'Ag'], xenon: [54, 'Xe'],
  platinum: [78, 'Pt'], gold: [79, 'Au'],
}

export function elementSeal(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean)
  for (let i = words.length - 1; i >= 0; i--) {
    const hit = ELEMENTS[words[i].toLowerCase()]
    if (hit) return { symbol: hit[1], number: hit[0], isElement: true }
  }
  const { monogram } = formatProviderDisplay({ provider: name, name })
  return { symbol: monogram, number: null, isElement: false }
}

function splitLabel(label) {
  const m = String(label).match(/^(.+?)\s*[(（]([^()（）]+)[)）]\s*$/)
  return m ? { family: m[1].trim(), variant: m[2].trim() } : { family: String(label).trim(), variant: '' }
}

/** 「Gemini 4 Neon (Medium)」→「Gemini 4 Neon · Medium」 */
export function formatAgyLabel(label) {
  const { family, variant } = splitLabel(label)
  return variant ? `${family} · ${variant}` : family
}

/**
 * 把 agy models 列表整理成可渲染的分节：同前缀、全部带思考档位的系列归成一张矩阵（列对齐），
 * 其余系列落进「其他模型」，每行一组变体胶囊。
 */
export function groupAgyModels(models, selectedId = '') {
  const families = []
  const byName = new Map()
  for (const item of Array.isArray(models) ? models : []) {
    const id = String(item?.id ?? '').trim()
    if (!id) continue
    const label = String(item?.label || id).trim()
    const { family, variant } = splitLabel(label)
    let fam = byName.get(family)
    if (!fam) {
      fam = { name: family, variants: [] }
      byName.set(family, fam)
      families.push(fam)
    }
    const level = variant ? LEVEL_RANK[variant.toLowerCase()] : undefined
    fam.variants.push({ id, label, variant, level: level ?? null, isSelected: id === selectedId })
  }

  const matrixGroups = new Map()
  const loose = []
  for (const fam of families) {
    const leveled = fam.variants.length > 0 && fam.variants.every(v => v.level !== null)
    const words = fam.name.split(/\s+/).filter(Boolean)
    if (leveled && words.length >= 2) {
      const prefix = words.slice(0, -1).join(' ')
      if (!matrixGroups.has(prefix)) matrixGroups.set(prefix, [])
      matrixGroups.get(prefix).push({ ...fam, rowLabel: words[words.length - 1] })
    } else {
      loose.push({ ...fam, rowLabel: fam.name })
    }
  }

  const toRow = (fam, columns) => {
    const seal = elementSeal(fam.rowLabel)
    const sorted = columns
      ? columns.map(level => fam.variants.find(v => v.level === level) ?? null)
      : fam.variants
    return {
      key: fam.name,
      family: fam.name,
      label: fam.rowLabel,
      seal,
      hasSelected: fam.variants.some(v => v.isSelected),
      cells: sorted.map(v => (v ? { id: v.id, label: v.label, text: v.variant || '选用', isSelected: v.isSelected } : null)),
    }
  }

  const sections = []
  for (const [prefix, fams] of matrixGroups) {
    // 只有一个系列时没必要拆前缀，整名落回「其他模型」更好读
    if (fams.length < 2) {
      for (const fam of fams) loose.push({ ...fam, rowLabel: fam.name })
      continue
    }
    const columns = [...new Set(fams.flatMap(f => f.variants.map(v => v.level)))].sort((a, b) => a - b)
    const columnLabels = columns.map(level => {
      for (const f of fams) {
        const hit = f.variants.find(v => v.level === level)
        if (hit) return hit.variant
      }
      return ''
    })
    sections.push({
      key: `matrix:${prefix}`,
      kind: 'matrix',
      title: prefix,
      columns: columnLabels,
      count: fams.reduce((sum, f) => sum + f.variants.length, 0),
      rows: fams.map(f => toRow(f, columns)),
    })
  }
  if (loose.length) {
    sections.push({
      key: 'loose',
      kind: 'loose',
      title: sections.length ? '其他模型' : '订阅模型',
      columns: [],
      count: loose.reduce((sum, f) => sum + f.variants.length, 0),
      rows: loose.map(f => toRow(f, null)),
    })
  }

  const total = families.reduce((sum, f) => sum + f.variants.length, 0)
  const selected = families.flatMap(f => f.variants).find(v => v.isSelected) ?? null
  return { sections, total, selected }
}

export function hostOf(url) {
  try {
    return new URL(String(url || '').trim()).host
  } catch {
    return ''
  }
}

function originOf(url) {
  try {
    return new URL(String(url || '').trim()).origin
  } catch {
    return ''
  }
}

export function matchPreset(baseUrl) {
  const clean = String(baseUrl || '').trim().replace(/\/+$/, '')
  return AGY_API_PRESETS.find(p => p.baseUrl === clean) ?? null
}

/** 订阅引擎当前实际走哪条通道：侧边栏对话直发 > 本机 agy CLI 后台直跑 > 复制协作指令。 */
export function subscriptionRoute({ canSend, agyAvailable }) {
  if (canSend) {
    return {
      id: 'chat',
      title: '侧边栏对话直发',
      short: '对话直发',
      note: agyAvailable
        ? '任务发到当前 Antigravity 对话，由对话里选的模型执行；下方模型只在全屏视图后台直跑时生效。'
        : '任务发到当前 Antigravity 对话，由对话里选的模型执行。',
    }
  }
  if (agyAvailable) {
    return { id: 'cli', title: '本机 agy CLI 后台直跑', short: 'agy 直跑', note: '全屏视图免复制，实时显示进度，生成后自动写回画布。' }
  }
  return { id: 'copy', title: '复制协作指令', short: '协作指令', note: '没有检测到本机 agy CLI，任务会复制成指令，粘贴到任意 Antigravity 对话里执行。' }
}

/**
 * 弹窗顶部的引擎状态：哪个引擎生效、各自的一句状态，以及直连表单的派生校验。
 */
export function describeAgyState(cfg, { canSend = false, agyAvailable = false, models = null, form = null } = {}) {
  const loading = !cfg
  const engine = cfg?.configured ? 'direct' : 'subscription'
  const route = subscriptionRoute({ canSend, agyAvailable })
  const agyModel = String(cfg?.agyModel || '')
  const listed = Array.isArray(models) ? models.find(m => m?.id === agyModel) : null
  // 指定的 agy 模型只作用于本机 CLI 后台直跑；没有 CLI 时任务进对话，由对话里选的模型执行
  const agyModelLabel = agyAvailable && agyModel ? formatAgyLabel(listed?.label || agyModel) : ''
  const agyModelMissing = Boolean(agyModel && Array.isArray(models) && models.length && !listed)

  const subscriptionValue = loading
    ? '读取中'
    : engine === 'subscription'
      ? (agyModelLabel || (agyAvailable ? '跟随 agy 当前模型' : '跟随对话所选模型'))
      : '未启用'
  const directValue = loading
    ? '读取中'
    : engine === 'direct'
      ? (cfg.model || '已启用')
      : cfg?.hasApiKey ? '已保存，未启用' : '未配置'

  let keyWillReset = false
  let needsKey = false
  let dirty = false
  if (form && cfg) {
    const typedKey = String(form.apiKey || '').trim()
    const baseOrigin = originOf(form.baseUrl)
    keyWillReset = Boolean(cfg.hasSavedKey && !typedKey && baseOrigin && baseOrigin !== originOf(cfg.baseUrl))
    needsKey = !typedKey && (keyWillReset || !cfg.hasApiKey)
    dirty = Boolean(typedKey)
      || String(form.baseUrl || '').trim().replace(/\/+$/, '') !== String(cfg.baseUrl || '').replace(/\/+$/, '')
      || String(form.model || '').trim() !== String(cfg.model || '')
  }

  return {
    loading,
    engine,
    route,
    agyModel,
    agyModelLabel,
    agyModelMissing,
    engines: [
      { id: 'subscription', label: 'Antigravity 订阅', tag: '免 Key', value: subscriptionValue, isLive: !loading && engine === 'subscription' },
      { id: 'direct', label: '自有 API 直连', tag: '', value: directValue, isLive: !loading && engine === 'direct' },
    ],
    directHost: hostOf(cfg?.baseUrl),
    keyWillReset,
    needsKey,
    dirty,
  }
}
