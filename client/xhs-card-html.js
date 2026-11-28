import { alpineCss } from './xhs-alpine-css.js'
// 小红书 1080×1440 HTML/CSS 视觉画布基础样式与兜底合成引擎。
// 纯函数模块：不依赖 node:*，也不访问浏览器全局 DOM 对象，可同时在 Node 测试与浏览器运行。
// 配色主题（XHS_STYLE_PRESETS）与页面自由 HTML/CSS 结构彻底正交：
// 切换配色主题仅更新 --xhs-* CSS 变量，绝不覆写已生成的卡片 HTML；
// 内置 .cd-* / .mn-* / .nb-* / .cb-* 组件类库供自由生成 HTML 混用，同时提供 8 种卡型兜底合成。

import {
  DERIVE_LIMITS,
  sanitizeCardImageUrl,
  sanitizeXhsCardHtml,
  sanitizeXhsCss,
} from '../src/derive-shared.js'

export const XHS_STYLE_PRESETS = [
  {
    id: 'claude',
    label: 'Claude 词元紫',
    desc: '经典紫白高对比，清透科技感',
    accent: '#6D3BF2',
    accentSoft: '#F2EEFF',
    accentLine: '#C9B8FC',
    bg: '#F7F7FA',
    cardBg: '#FFFFFF',
    mutedBg: '#F1F1F6',
    darkBg: '#160B38',
    ink: '#0A0A0A',
    ink2: '#525263',
    ink3: '#8A8A9E',
    line: '#E4E4EE',
  },
  {
    id: 'editorial',
    label: 'Anthropic 暖砂',
    desc: '杂志陶土橙与暖砂纸感，柔和高级',
    accent: '#C85A32',
    accentSoft: '#F9EFEA',
    accentLine: '#E6B8A6',
    bg: '#FAF7F2',
    cardBg: '#FFFFFF',
    mutedBg: '#F2EDE6',
    darkBg: '#22140E',
    ink: '#141210',
    ink2: '#57504A',
    ink3: '#8C827A',
    line: '#D8CFC3',
  },
  {
    id: 'tech',
    label: '冷白科技蓝',
    desc: '工程蓝与浅灰网格，理性架构感',
    accent: '#2563EB',
    accentSoft: '#EDF3FF',
    accentLine: '#B6CEFA',
    bg: '#F6F8FC',
    cardBg: '#FFFFFF',
    mutedBg: '#EEF2F8',
    darkBg: '#0E1B38',
    ink: '#0B1220',
    ink2: '#4B5565',
    ink3: '#8490A3',
    line: '#E1E7F0',
  },
  {
    id: 'emerald',
    label: '极客青绿',
    desc: '清透薄荷底与森林绿高光，清爽利落',
    accent: '#059669',
    accentSoft: '#E8F8F2',
    accentLine: '#A7E3CB',
    bg: '#F6FAF8',
    cardBg: '#FFFFFF',
    mutedBg: '#ECF3F0',
    darkBg: '#09241C',
    ink: '#0A1814',
    ink2: '#485E56',
    ink3: '#7E968E',
    line: '#DCE8E3',
  },
  {
    id: 'bold',
    label: '海报洋红',
    desc: '高反差红黑撞色，强视觉冲击力',
    accent: '#E11D48',
    accentSoft: '#FFE4E8',
    accentLine: '#FDA4AF',
    bg: '#F8F7F9',
    cardBg: '#FFFFFF',
    mutedBg: '#F1EFF4',
    darkBg: '#141118',
    ink: '#0A0A0C',
    ink2: '#52505B',
    ink3: '#8B8896',
    line: '#E5E3EC',
  },
  {
    id: 'theme',
    label: '跟随排版主题',
    desc: '自动继承当前公众号文章的主题色板',
    accent: '#6D3BF2',
    accentSoft: '#F2EEFF',
    accentLine: '#C9B8FC',
    bg: '#F7F7FA',
    cardBg: '#FFFFFF',
    mutedBg: '#F1F1F6',
    darkBg: '#161822',
    ink: '#0A0A0A',
    ink2: '#525263',
    ink3: '#8A8A9E',
    line: '#E4E4EE',
  },
]

const LEGACY_PRESET_MAP = {
  manual: 'editorial',
  notebook: 'editorial',
  chalkboard: 'emerald',
}

export const FONT_FAMILIES = {
  noto: '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif',
  pingfang: '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif',
  serif: '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif',
  mono: '"JetBrains Mono", "SFMono-Regular", Menlo, Monaco, Consolas, monospace',
}

export const DEFAULT_XHS_TWEAKS = {
  preset: 'claude',
  accent: '',
  surface: '',
  cardBg: '',
  scale: 1,
  density: 1,
  radius: 20,
  font: 'noto',
  decor: 'auto',
  decorScope: 'smart',
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function resolvePresetConfig({ deckStyle = 'tech', tweaks = {} } = {}) {
  const merged = { ...DEFAULT_XHS_TWEAKS, ...(tweaks || {}) }
  let presetId = merged.preset
  if (presetId && LEGACY_PRESET_MAP[presetId]) {
    presetId = LEGACY_PRESET_MAP[presetId]
  }
  if (!presetId) {
    presetId = deckStyle === 'editorial' ? 'editorial' : deckStyle === 'bold' ? 'bold' : 'claude'
  }
  return XHS_STYLE_PRESETS.find(p => p.id === presetId) || XHS_STYLE_PRESETS[0]
}

export function resolveXhsThemeVars({ deckStyle = 'tech', palette = {}, tweaks = {} } = {}) {
  const merged = { ...DEFAULT_XHS_TWEAKS, ...(tweaks || {}) }
  const base = resolvePresetConfig({ deckStyle, tweaks })
  const useThemePalette = base.id === 'theme' && palette?.main

  const accent = merged.accent || (useThemePalette ? palette.main : base.accent)
  const accentSoft = useThemePalette ? (palette.tint || base.accentSoft) : base.accentSoft
  const accentLine = useThemePalette ? (palette.line || base.accentLine) : base.accentLine
  const bg = merged.surface || (useThemePalette ? (palette.soft || base.bg) : base.bg)
  const cardBg = merged.cardBg || base.cardBg
  const scale = typeof merged.scale === 'number' && Number.isFinite(merged.scale) ? merged.scale : 1
  const density = typeof merged.density === 'number' && Number.isFinite(merged.density) ? merged.density : 1
  const radius = typeof merged.radius === 'number' && Number.isFinite(merged.radius) ? merged.radius : 20
  const fontStack = FONT_FAMILIES[merged.font] || FONT_FAMILIES.noto

  return {
    '--xhs-accent': accent,
    '--xhs-tint': accentSoft,
    '--xhs-accent-line': accentLine,
    '--xhs-bg': bg,
    '--xhs-card': cardBg,
    '--xhs-muted-bg': base.mutedBg,
    '--xhs-dark': base.darkBg,
    '--xhs-ink': base.ink,
    '--xhs-ink2': base.ink2,
    '--xhs-ink3': base.ink3,
    '--xhs-line': base.line,
    '--xhs-scale': String(scale),
    '--xhs-density': String(density),
    '--xhs-radius': `${radius}px`,
    '--xhs-font': fontStack,
    '--xhs-mono': FONT_FAMILIES.mono,
  }
}

export function themeVarsToCssText(vars) {
  return Object.entries(vars)
    .map(([k, v]) => `${k}: ${v};`)
    .join(' ')
}

export const XHS_ARTBOARD_CSS = `
.xhs-artboard, .xhs-artboard * {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}
.xhs-artboard {
  width: 1080px;
  height: 1440px;
  padding: calc(62px * var(--xhs-density, 1)) calc(68px * var(--xhs-density, 1)) calc(48px * var(--xhs-density, 1));
  background: var(--xhs-bg, #F7F7FA);
  color: var(--xhs-ink, #0A0A0A);
  font-family: var(--xhs-font, "Noto Sans SC", "PingFang SC", sans-serif);
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  font-size: calc(26px * var(--xhs-scale, 1));
  line-height: 1.45;
  gap: calc(22px * var(--xhs-density, 1));
  position: relative;
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
}
.xhs-artboard > .xhs-ambient-decor {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
}
.xhs-artboard > :not(.xhs-ambient-decor) {
  z-index: 1;
}
.xhs-artboard :where(h1, h2, h3, h4, strong, b) {
  line-height: 1.28;
}
.xhs-artboard :where(p, li, span, div, td, th) {
  line-height: 1.45;
}
.xhs-artboard.is-dark-artboard {
  background: #12131A;
  color: #F7F8FC;
  --xhs-bg: #12131A !important;
  --xhs-card: #1C1E2A !important;
  --xhs-muted-bg: #232636 !important;
  --xhs-ink: #F7F8FC !important;
  --xhs-ink2: #A6ACCD !important;
  --xhs-ink3: #6E7494 !important;
  --xhs-line: #2E3247 !important;
}
.cd-ribbon {
  position: absolute;
  top: -20px;
  right: 76px;
  width: 240px;
  height: 210px;
  background: linear-gradient(155deg, color-mix(in srgb, var(--xhs-accent) 26%, #FFFFFF), color-mix(in srgb, var(--xhs-accent) 8%, #FFFFFF));
  clip-path: polygon(24% 0%, 100% 0%, 74% 100%, 0% 78%);
  border-radius: 0 0 28px 28px;
  pointer-events: none;
  z-index: 0;
}
.cd-header {
  display: flex;
  flex-direction: column;
  gap: 12px;
  position: relative;
  z-index: 1;
}
.cd-eyebrow-row {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}
.cd-eyebrow {
  font-size: calc(23px * var(--xhs-scale, 1));
  font-weight: 800;
  color: var(--xhs-accent, #6D3BF2);
  letter-spacing: 0.01em;
  line-height: 1.3;
}
.cd-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 18px;
  border-radius: 999px;
  background: #E5F7ED;
  color: #15803D;
  font-size: calc(22px * var(--xhs-scale, 1));
  font-weight: 800;
  line-height: 1.2;
}
.cd-accent-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 18px;
  border-radius: 999px;
  background: var(--xhs-tint, #F2EEFF);
  color: var(--xhs-accent, #6D3BF2);
  border: 1px solid var(--xhs-accent-line, #C9B8FC);
  font-size: calc(21px * var(--xhs-scale, 1));
  font-weight: 800;
  line-height: 1.2;
}
.cd-eyebrow-sub {
  font-size: calc(22px * var(--xhs-scale, 1));
  font-weight: 600;
  color: var(--xhs-ink2, #525263);
}
.cd-title {
  font-size: calc(56px * var(--xhs-scale, 1));
  font-weight: 900;
  color: var(--xhs-ink, #0A0A0A);
  line-height: 1.2;
  letter-spacing: -0.02em;
}
.cd-title-xl {
  font-size: calc(70px * var(--xhs-scale, 1));
  font-weight: 900;
  color: var(--xhs-ink, #0A0A0A);
  line-height: 1.18;
  letter-spacing: -0.025em;
}
.cd-hl {
  color: var(--xhs-accent, #6D3BF2);
}
.cd-sub {
  font-size: calc(25px * var(--xhs-scale, 1));
  font-weight: 500;
  color: var(--xhs-ink2, #525263);
  line-height: 1.45;
}
.cd-main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: calc(20px * var(--xhs-density, 1));
  position: relative;
  z-index: 1;
}
.cd-code-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}
.cd-code-pill {
  display: inline-flex;
  align-items: center;
  padding: 8px 18px;
  border-radius: 10px;
  background: var(--xhs-muted-bg, #F1F1F6);
  color: var(--xhs-ink, #0A0A0A);
  font-family: var(--xhs-mono, monospace);
  font-size: calc(21px * var(--xhs-scale, 1));
  font-weight: 700;
}
.cd-dark-pill {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  align-self: flex-start;
  padding: 14px 26px;
  border-radius: 14px;
  background: var(--xhs-dark, #160B38);
  color: #FFFFFF;
  font-size: calc(26px * var(--xhs-scale, 1));
  font-weight: 800;
}
.cd-outline-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.cd-outline-tag {
  display: inline-flex;
  align-items: center;
  padding: 10px 22px;
  border-radius: 12px;
  background: var(--xhs-card, #FFFFFF);
  border: 2px solid var(--xhs-accent-line, #C9B8FC);
  color: var(--xhs-accent, #6D3BF2);
  font-size: calc(23px * var(--xhs-scale, 1));
  font-weight: 800;
}
.cd-card, .cd-table-card, .xhs-artboard :where(.cd-panel) {
  background: var(--xhs-card, #FFFFFF);
  border: 1.5px solid var(--xhs-line, #E4E4EE);
  border-radius: var(--xhs-radius, 20px);
  padding: calc(24px * var(--xhs-density, 1)) calc(28px * var(--xhs-density, 1));
  display: flex;
  flex-direction: column;
  gap: 14px;
  box-shadow: 0 6px 24px rgba(15, 15, 35, 0.03);
}
.xhs-artboard :where(.cd-panel > strong) {
  font-size: calc(28px * var(--xhs-scale, 1));
  font-weight: 800;
  color: var(--xhs-ink, #0A0A0A);
  line-height: 1.3;
}
.xhs-artboard :where(.cd-panel > p) {
  font-size: calc(22px * var(--xhs-scale, 1));
  color: var(--xhs-ink2, #525263);
  line-height: 1.48;
}
.cd-grow {
  flex: 1;
  justify-content: space-between;
}
.cd-section-tag {
  font-size: calc(23px * var(--xhs-scale, 1));
  font-weight: 800;
  color: var(--xhs-ink, #0A0A0A);
}
.cd-section-tag.is-accent {
  color: var(--xhs-accent, #6D3BF2);
}
.cd-table {
  width: 100%;
  border-collapse: collapse;
}
.cd-table th {
  text-align: left;
  font-size: calc(20px * var(--xhs-scale, 1));
  font-weight: 700;
  color: var(--xhs-ink3, #8A8A9E);
  padding: 8px 10px 12px 0;
  border-bottom: 1.5px solid var(--xhs-line, #E4E4EE);
}
.cd-table td {
  padding: 14px 10px 14px 0;
  border-bottom: 1px solid var(--xhs-line, #E4E4EE);
  font-size: calc(23px * var(--xhs-scale, 1));
  color: var(--xhs-ink, #0A0A0A);
  vertical-align: middle;
}
.cd-table tr:last-child td {
  border-bottom: none;
}
.cd-table td.is-bold {
  font-weight: 800;
  width: 28%;
}
.cd-table td.is-muted {
  color: var(--xhs-ink2, #525263);
}
.cd-alert-bar {
  padding: 14px 20px;
  border-radius: 12px;
  background: #FFF1F0;
  color: #E11D48;
  font-size: calc(22px * var(--xhs-scale, 1));
  font-weight: 800;
  display: flex;
  align-items: center;
  gap: 10px;
}
.cd-flow-arrow {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: calc(34px * var(--xhs-scale, 1));
  font-weight: 900;
  color: var(--xhs-ink, #0A0A0A);
  line-height: 1;
}
.cd-dark-panel {
  background: var(--xhs-dark, #160B38);
  color: #FFFFFF;
  border-radius: calc(var(--xhs-radius, 20px) - 4px);
  padding: 20px 26px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.cd-dark-panel-title {
  font-size: calc(28px * var(--xhs-scale, 1));
  font-weight: 900;
  color: #FFFFFF;
}
.cd-dark-panel-tag {
  font-size: calc(21px * var(--xhs-scale, 1));
  font-weight: 700;
  color: #D8CEFF;
  background: rgba(255, 255, 255, 0.12);
  padding: 6px 16px;
  border-radius: 999px;
}
.cd-card.cd-grow + .cd-col-grid:has(> .cd-bento > .cd-bento-body) {
  flex: 0 0 auto;
}
.cd-col-grid {
  display: grid;
  grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr));
  gap: 16px;
  flex: 1;
}
.cd-metrics-grid {
  grid-template-columns: repeat(6, minmax(0, 1fr));
}
.cd-metrics-grid .cd-metric-num {
  overflow-wrap: anywhere;
}
.cd-bento {
  background: var(--xhs-card, #FFFFFF);
  border: 1.5px solid var(--xhs-line, #E4E4EE);
  border-radius: calc(var(--xhs-radius, 20px) - 4px);
  padding: 24px 26px;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 14px;
}
.cd-bento.is-tint {
  background: var(--xhs-tint, #F2EEFF);
  border-color: var(--xhs-accent-line, #C9B8FC);
}
.cd-bento-title {
  font-size: calc(28px * var(--xhs-scale, 1));
  font-weight: 900;
  color: var(--xhs-accent, #6D3BF2);
  line-height: 1.25;
}
.cd-bento-title.is-ink {
  color: var(--xhs-ink, #0A0A0A);
}
.cd-bento-body {
  font-size: calc(22px * var(--xhs-scale, 1));
  font-weight: 500;
  color: var(--xhs-ink2, #525263);
  line-height: 1.5;
}
.cd-metric-num {
  font-size: calc(50px * var(--xhs-scale, 1));
  font-weight: 900;
  color: var(--xhs-accent, #6D3BF2);
  line-height: 1.08;
  letter-spacing: -0.02em;
}
.cd-metric-label {
  font-size: calc(21px * var(--xhs-scale, 1));
  font-weight: 700;
  color: var(--xhs-ink2, #525263);
}
.cd-metric-sub {
  font-size: calc(19px * var(--xhs-scale, 1));
  color: var(--xhs-ink3, #8A8A9E);
  line-height: 1.4;
}
.cd-kv-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 28px;
  padding: 20px 26px;
  background: var(--xhs-card, #FFFFFF);
  border: 1.5px solid var(--xhs-line, #E4E4EE);
  border-radius: var(--xhs-radius, 20px);
}
.cd-kv-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cd-kv-k {
  font-size: calc(19px * var(--xhs-scale, 1));
  font-weight: 600;
  color: var(--xhs-ink3, #8A8A9E);
}
.cd-kv-v {
  font-size: calc(24px * var(--xhs-scale, 1));
  font-weight: 800;
  color: var(--xhs-ink, #0A0A0A);
}
.cd-step-list {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  flex: 1;
}
.cd-step-item {
  display: flex;
  align-items: flex-start;
  gap: 18px;
  padding: 22px 24px;
  border-radius: calc(var(--xhs-radius, 20px) - 2px);
  background: var(--xhs-muted-bg, #F1F1F6);
  flex: 1;
}
.cd-step-num {
  width: 42px;
  height: 42px;
  border-radius: 999px;
  background: var(--xhs-accent, #6D3BF2);
  color: #FFFFFF;
  font-size: calc(22px * var(--xhs-scale, 1));
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  margin-top: 2px;
}
.cd-step-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
}
.cd-step-title {
  font-size: calc(28px * var(--xhs-scale, 1));
  font-weight: 900;
  color: var(--xhs-ink, #0A0A0A);
  line-height: 1.3;
}
.cd-step-desc {
  font-size: calc(23px * var(--xhs-scale, 1));
  font-weight: 500;
  color: var(--xhs-ink2, #525263);
  line-height: 1.45;
}
.cd-slot {
  border: 2.5px dashed var(--xhs-accent-line, #C9B8FC);
  background: color-mix(in srgb, var(--xhs-tint, #F2EEFF) 72%, #FFFFFF);
  border-radius: var(--xhs-radius, 20px);
  padding: 28px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 10px;
  min-height: 240px;
  flex: 1;
}
.cd-slot-title {
  font-size: calc(28px * var(--xhs-scale, 1));
  font-weight: 900;
  color: var(--xhs-accent, #6D3BF2);
}
.cd-slot-sub {
  font-size: calc(22px * var(--xhs-scale, 1));
  font-weight: 600;
  color: var(--xhs-accent, #6D3BF2);
  opacity: 0.85;
}
.cd-shot-window {
  background: var(--xhs-card, #FFFFFF);
  border: 1.5px solid var(--xhs-line, #E4E4EE);
  border-radius: var(--xhs-radius, 20px);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  flex: 0 1 auto;
  min-height: 180px;
  max-height: 520px;
  box-shadow: 0 8px 28px rgba(15, 15, 35, 0.06);
}
.cd-shot-bar {
  height: 42px;
  padding: 0 18px;
  background: var(--xhs-muted-bg, #F1F1F6);
  border-bottom: 1px solid var(--xhs-line, #E4E4EE);
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  position: relative;
  z-index: 2;
}
.cd-shot-dot {
  width: 11px;
  height: 11px;
  border-radius: 999px;
}
.cd-shot-label {
  margin-left: auto;
  font-size: 16px;
  font-weight: 800;
  color: var(--xhs-accent, #6D3BF2);
  background: var(--xhs-tint, #F2EEFF);
  padding: 2px 10px;
  border-radius: 6px;
}
.cd-shot-frame {
  width: 100%;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  position: relative;
  background: var(--xhs-muted-bg, #F1F1F6);
}
.cd-shot-img {
  width: 100%;
  height: auto;
  max-height: 460px;
  flex: 1;
  min-height: 0;
  object-fit: contain;
  object-position: 50% 50%;
  display: block;
}
.cd-callout {
  background: var(--xhs-tint, #F2EEFF);
  border: 1.5px solid var(--xhs-accent-line, #C9B8FC);
  border-radius: calc(var(--xhs-radius, 20px) - 2px);
  padding: 20px 26px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.cd-callout-line {
  font-size: calc(23px * var(--xhs-scale, 1));
  font-weight: 800;
  color: var(--xhs-ink, #0A0A0A);
  line-height: 1.45;
}
.cd-cover-wave {
  margin: 0 calc(-68px * var(--xhs-density, 1)) calc(-48px * var(--xhs-density, 1));
  padding: 36px calc(68px * var(--xhs-density, 1)) 40px;
  background: linear-gradient(135deg, color-mix(in srgb, var(--xhs-accent) 22%, #FFFFFF), color-mix(in srgb, var(--xhs-accent) 10%, #FFFFFF));
  border-top: 1px solid var(--xhs-accent-line, #C9B8FC);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}
.cd-wave-meta {
  font-size: calc(22px * var(--xhs-scale, 1));
  font-weight: 700;
  color: var(--xhs-ink, #0A0A0A);
}
.cd-wave-cta {
  padding: 12px 26px;
  border-radius: 999px;
  background: #FFFFFF;
  color: var(--xhs-ink, #0A0A0A);
  font-size: calc(22px * var(--xhs-scale, 1));
  font-weight: 800;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.06);
}
.cd-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: calc(20px * var(--xhs-scale, 1));
  font-weight: 600;
  color: var(--xhs-ink3, #8A8A9E);
  padding-top: 4px;
  position: relative;
  z-index: 1;
}
.cd-footer > :only-child {
  flex: 1;
  width: 100%;
}

/* === 流派 B：说明书（大号数字 + 黄色标签工具手册风）=== */
.mn-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 18px;
  border-bottom: 2.5px solid #111111;
  font-size: calc(24px * var(--xhs-scale, 1));
  font-weight: 900;
  color: #111111;
}
.mn-formula-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.mn-io-label {
  font-size: calc(25px * var(--xhs-scale, 1));
  font-weight: 700;
  color: #78746C;
}
.mn-io-row {
  display: flex;
  align-items: center;
  gap: 22px;
  flex-wrap: wrap;
}
.mn-io-huge {
  font-size: calc(74px * var(--xhs-scale, 1));
  font-weight: 900;
  color: #111111;
  line-height: 1.08;
  letter-spacing: -0.03em;
}
.mn-yellow-tag {
  display: inline-flex;
  align-items: center;
  padding: 12px 26px;
  background: #FACC15;
  color: #111111;
  font-size: calc(30px * var(--xhs-scale, 1));
  font-weight: 900;
  transform: rotate(-2.2deg);
  box-shadow: 0 4px 12px rgba(0,0,0,0.08);
}
.mn-yellow-box {
  display: inline-flex;
  align-items: center;
  padding: 6px 18px;
  background: #FACC15;
  color: #111111;
  font-size: calc(27px * var(--xhs-scale, 1));
  font-weight: 900;
}
.mn-spec-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-top: 2px solid #111111;
  border-bottom: 2px solid #111111;
}
.mn-spec-cell {
  padding: 18px 20px;
  border-right: 1.5px solid #111111;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.mn-spec-cell:first-child {
  padding-left: 4px;
}
.mn-spec-cell:last-child {
  border-right: none;
}
.mn-spec-k {
  font-size: calc(20px * var(--xhs-scale, 1));
  font-weight: 600;
  color: #78746C;
}
.mn-spec-v {
  font-size: calc(28px * var(--xhs-scale, 1));
  font-weight: 900;
  color: #111111;
  line-height: 1.25;
}
.mn-step-hero {
  display: flex;
  align-items: center;
  gap: 32px;
}
.mn-giant-num {
  font-size: calc(134px * var(--xhs-scale, 1));
  font-weight: 900;
  color: #111111;
  line-height: 0.86;
  letter-spacing: -0.05em;
  font-family: "Arial Black", "Helvetica Neue", var(--xhs-font);
}
.mn-frame-box {
  background: #FFFFFF;
  border: 2.5px solid #111111;
  padding: 24px 26px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 16px;
  flex: 1;
  min-height: 0;
}
.mn-pin-num {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  background: #111111;
  color: #FFFFFF;
  font-size: 21px;
  font-weight: 900;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
}

/* === 流派 A：备课本（红笔圈画 + 黄色便利贴手账风，完整统一原语）=== */
.nb-paper {
  background-color: color-mix(in srgb, var(--xhs-bg, #FCF9F0) 65%, #FCF9F0);
  background-image:
    linear-gradient(to bottom, transparent 47px, color-mix(in srgb, var(--xhs-line, #DFD6C7) 80%, #D6CCB8) 48px),
    linear-gradient(to right, transparent 58px, color-mix(in srgb, var(--xhs-accent, #C83E31) 42%, transparent) 58px, color-mix(in srgb, var(--xhs-accent, #C83E31) 42%, transparent) 60px, transparent 60px);
  background-size: 100% 48px, 100% 100%;
  background-position: 0 24px, 0 0;
  padding: 32px 36px 28px 82px;
  border-radius: 12px;
  border: 1.5px solid var(--xhs-line, #DFD6C7);
}
.nb-margin-tag {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 19px;
  font-weight: 800;
  color: var(--xhs-accent, #C83E31);
}
.nb-stamp {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px 22px;
  border: 2.5px solid var(--xhs-accent, #C83E31);
  border-radius: 999px;
  color: var(--xhs-accent, #C83E31);
  font-size: calc(22px * var(--xhs-scale, 1));
  font-weight: 900;
  box-shadow: inset 0 0 0 2px #FCFBF6, inset 0 0 0 3.5px color-mix(in srgb, var(--xhs-accent, #C83E31) 55%, transparent);
  transform: rotate(-2deg);
}
.nb-red-note {
  color: var(--xhs-accent, #C83E31);
  font-size: calc(26px * var(--xhs-scale, 1));
  font-weight: 800;
  letter-spacing: 0.01em;
}
.nb-red-circle {
  display: inline-block;
  padding: 2px 16px;
  border: 3px solid var(--xhs-accent, #C83E31);
  border-radius: 50% 45% 52% 48% / 45% 52% 48% 50%;
  color: var(--xhs-ink, #181615);
}
.nb-dark-cmd {
  background: #221F1D;
  color: #FFFFFF;
  padding: 20px 26px;
  border-radius: 14px;
  font-size: calc(24px * var(--xhs-scale, 1));
  font-weight: 800;
  line-height: 1.45;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.1);
}
.nb-sticky,
.nb-tape-note {
  background: #FFF3B0;
  color: #1F1B16;
  padding: 20px 24px;
  border-radius: 6px;
  box-shadow: 0 8px 20px rgba(80, 65, 20, 0.1);
  transform: rotate(-1.2deg);
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-left: 4px solid var(--xhs-accent, #C83E31);
}
.nb-highlight {
  background: linear-gradient(180deg, transparent 52%, #FEF08A 52%, #FEF08A 94%, transparent 94%);
  padding: 0 5px;
}
.nb-check-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 0;
  border-bottom: 1.5px dashed var(--xhs-line, #D8CFC3);
}
.nb-fill-blank {
  display: flex;
  align-items: baseline;
  gap: 16px;
  padding-top: 12px;
  font-size: calc(34px * var(--xhs-scale, 1));
  font-weight: 900;
}
.nb-blank-line {
  flex: 1;
  border-bottom: 3px solid #181615;
  color: var(--xhs-accent, #C83E31);
  font-size: calc(44px * var(--xhs-scale, 1));
  font-weight: 900;
  text-align: center;
  padding-bottom: 4px;
}

/* === 流派 C：黑板（粉笔字 + 磁吸贴课堂板书风）=== */
.cb-board {
  background: radial-gradient(circle at 30% 25%, #2D4D3F 0%, #223B30 70%, #1C3128 100%);
  border: 20px solid #6E4E32;
  box-shadow: inset 0 0 40px rgba(0, 0, 0, 0.32);
  color: #F6F8F6;
}
.cb-chalk-yellow {
  color: #F6D365;
}
.cb-chalk-underline {
  text-decoration: underline wavy #F6D365;
  text-underline-offset: 10px;
}
.cb-pinned-paper {
  background: #FFFFFF;
  color: #18181B;
  border-radius: 12px;
  padding: 30px 28px 24px;
  position: relative;
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.28);
  transform: rotate(-0.6deg);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 16px;
  flex: 1;
  min-height: 0;
}
.cb-magnet {
  width: 34px;
  height: 34px;
  border-radius: 999px;
  position: absolute;
  top: -15px;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.35), inset 0 3px 5px rgba(255, 255, 255, 0.4);
  z-index: 5;
}
.cb-chalk-tray {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 10px;
  border-top: 2px solid rgba(255, 255, 255, 0.16);
  color: #B7D0C4;
  font-size: calc(20px * var(--xhs-scale, 1));
  font-weight: 700;
}

/* ==================== 1. 复古科技报纸 / 纽约客专栏原语 (.ny-*) ==================== */
.ny-masthead {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  border-top: 3px solid var(--xhs-ink);
  border-bottom: 1px solid var(--xhs-ink);
  padding: 10px 0;
  font-family: var(--xhs-mono);
  font-size: 18px;
  line-height: 1.2;
  letter-spacing: 0.08em;
  color: var(--xhs-ink2);
  text-transform: uppercase;
}
.ny-kicker {
  font-family: var(--xhs-mono);
  font-size: 19px;
  font-weight: 800;
  letter-spacing: 0.09em;
  color: var(--xhs-accent);
  text-transform: uppercase;
  line-height: 1.3;
}
.ny-serif-title {
  margin: 0;
  font-family: Georgia, "Songti SC", "Noto Serif SC", serif;
  font-size: calc(60px * var(--xhs-scale, 1));
  font-weight: 900;
  line-height: 1.15;
  letter-spacing: -0.02em;
  color: var(--xhs-ink);
}
.ny-pullquote {
  margin: 0;
  padding: 0 0 8px;
  border-bottom: 2px solid var(--xhs-accent);
  font-family: Georgia, "Songti SC", "Noto Serif SC", serif;
  font-size: calc(30px * var(--xhs-scale, 1));
  font-weight: 800;
  line-height: 1.38;
  color: var(--xhs-ink);
}
.ny-dropcap {
  float: left;
  font-family: Georgia, "Songti SC", "Noto Serif SC", serif;
  font-size: calc(74px * var(--xhs-scale, 1));
  font-weight: 900;
  line-height: 0.86;
  padding: 6px 12px 0 0;
  color: var(--xhs-ink);
}
.ny-cols {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 28px;
  flex: 1;
  min-height: 0;
}
.ny-col {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}
.ny-cols > .ny-col + .ny-col {
  border-left: 1px solid var(--xhs-line);
  padding-left: 28px;
}
.ny-fig {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--xhs-line);
  background: var(--xhs-card);
}
.ny-fig img {
  width: 100%;
  height: auto;
  display: block;
  object-fit: cover;
}
.ny-fig-cap {
  font-family: var(--xhs-mono);
  font-size: 18px;
  line-height: 1.35;
  color: var(--xhs-ink3);
}
.ny-ledger {
  display: flex;
  height: 14px;
  width: 100%;
  background: var(--xhs-muted-bg);
  border: 1px solid var(--xhs-line);
  overflow: hidden;
}
.ny-ledger-fill {
  background: var(--xhs-accent);
  height: 100%;
}
.ny-endmark {
  display: inline-block;
  color: var(--xhs-ink);
  font-size: 18px;
  line-height: 1;
}

/* ==================== 2. 瑞士大字报 + 荧光笔批注原语 (.sw-* / .hl-mark) ==================== */
.sw-heavy-rule,
.swiss-heavy-rule {
  border: 0;
  border-top: 3px solid var(--xhs-ink);
  margin: 0;
}
.sw-rule,
.swiss-rule {
  border: 0;
  border-top: 1px solid var(--xhs-line);
  margin: 0;
}
.sw-anchor {
  font-size: calc(88px * var(--xhs-scale, 1));
  font-weight: 900;
  line-height: 0.96;
  letter-spacing: -0.04em;
  color: var(--xhs-ink);
}
.hl-mark {
  background: linear-gradient(180deg, transparent 52%, rgba(250, 204, 21, 0.5) 52%, rgba(250, 204, 21, 0.5) 92%, transparent 92%);
  padding: 0 4px;
}
.sw-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px 32px;
}
.sw-cell {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 14px;
  border-top: 1px solid var(--xhs-line);
}
.sw-note {
  padding: 18px 22px;
  background: var(--xhs-tint);
  border-left: 5px solid var(--xhs-accent);
  font-size: calc(23px * var(--xhs-scale, 1));
  line-height: 1.48;
  color: var(--xhs-ink);
}

/* ==================== 3. Monocle 日系深度杂志原语 (.mo-*) ==================== */
.mo-issue-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--xhs-line);
  font-family: var(--xhs-mono);
  font-size: 18px;
  letter-spacing: 0.1em;
  color: var(--xhs-ink3);
  text-transform: uppercase;
}
.mo-giant-num {
  font-family: Georgia, "Songti SC", "Noto Serif SC", serif;
  font-size: calc(96px * var(--xhs-scale, 1));
  font-weight: 400;
  line-height: 0.88;
  color: var(--xhs-line);
  letter-spacing: -0.04em;
}
.mo-body-with-rail {
  display: grid;
  grid-template-columns: 44px 1fr;
  gap: 24px;
  flex: 1;
  min-height: 0;
}
.mo-rail {
  writing-mode: vertical-rl;
  font-size: 18px;
  letter-spacing: 0.16em;
  color: var(--xhs-ink3);
  border-right: 1px solid var(--xhs-line);
  padding-right: 14px;
  display: flex;
  align-items: flex-start;
}
.mo-split {
  display: grid;
  grid-template-columns: 0.36fr 0.64fr;
  gap: 28px;
  align-items: start;
}
.mo-hairline-item {
  padding: 18px 0;
  border-top: 1px solid var(--xhs-line);
}
.mo-letter-end {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 28px 32px;
  background: var(--xhs-card);
  border-top: 2px solid var(--xhs-ink);
  border-bottom: 1px solid var(--xhs-line);
}

/* ==================== 4. 工业工具说明书原语 (.ind-*) ==================== */
.ind-frame {
  border: 2px solid var(--xhs-ink);
  background: var(--xhs-card);
  padding: 24px 28px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.ind-tag {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  background: var(--xhs-ink);
  color: #FFFFFF;
  font-family: var(--xhs-mono);
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.06em;
  line-height: 1.2;
}
.ind-tag-accent {
  background: var(--xhs-accent);
  color: #FFFFFF;
}
.ind-tag-tint {
  background: var(--xhs-tint);
  color: var(--xhs-accent);
  border: 1px solid var(--xhs-accent-line);
}
.ind-giant-num {
  font-family: var(--xhs-mono);
  font-size: calc(88px * var(--xhs-scale, 1));
  font-weight: 900;
  line-height: 0.92;
  letter-spacing: -0.04em;
  color: var(--xhs-accent);
}
.ind-io-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  padding: 18px 22px;
  background: var(--xhs-dark);
  color: #FFFFFF;
}
.ind-io-bar * {
  color: #FFFFFF;
}
.ind-spec-row {
  display: grid;
  grid-template-columns: 160px 1fr;
  gap: 18px;
  padding: 14px 0;
  border-bottom: 1.5px solid var(--xhs-line);
  align-items: baseline;
}
.ind-tear-note {
  padding: 18px 22px;
  background: var(--xhs-dark);
  color: #FFFFFF;
  border-top: 2px dashed rgba(255, 255, 255, 0.35);
}
.ind-tear-note * {
  color: #FFFFFF;
}

/* ==================== 5. 工程实测报告原语 (.tc-*) ==================== */
.tc-term {
  background: #0F172A;
  color: #F8FAFC;
  border-radius: 14px;
  padding: 20px 24px;
  font-family: var(--xhs-mono);
  font-size: calc(21px * var(--xhs-scale, 1));
  line-height: 1.55;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.14);
}
.tc-term * {
  color: #F8FAFC;
}
.tc-term-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.14);
  font-size: 17px;
  opacity: 0.78;
}
.tc-kpi-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}
.tc-kpi-card {
  background: var(--xhs-card);
  border: 1.5px solid var(--xhs-line);
  border-radius: var(--xhs-radius, 14px);
  padding: 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.tc-meter {
  width: 100%;
  height: 12px;
  border-radius: 999px;
  background: var(--xhs-muted-bg);
  overflow: hidden;
}
.tc-meter-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--xhs-accent);
}
.tc-diff-table {
  width: 100%;
  border-collapse: collapse;
  background: var(--xhs-card);
  border: 1.5px solid var(--xhs-line);
}
.tc-diff-table th,
.tc-diff-table td {
  padding: 15px 18px;
  border-bottom: 1px solid var(--xhs-line);
  text-align: left;
  font-size: calc(22px * var(--xhs-scale, 1));
}
.tc-diff-table th {
  background: var(--xhs-muted-bg);
  font-family: var(--xhs-mono);
  font-size: 18px;
  font-weight: 800;
  color: var(--xhs-ink2);
}
.tc-chip {
  display: inline-flex;
  align-items: center;
  padding: 5px 14px;
  border-radius: 8px;
  background: var(--xhs-tint);
  color: var(--xhs-accent);
  border: 1px solid var(--xhs-accent-line);
  font-family: var(--xhs-mono);
  font-size: 18px;
  font-weight: 800;
}

/* ==================== 6. 编辑部杂志画报原语 (.ed-*) ==================== */
.ed-kicker {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  font-size: 19px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: var(--xhs-accent);
  text-transform: uppercase;
}
.ed-kicker::before {
  content: "";
  width: 28px;
  height: 2px;
  background: var(--xhs-accent);
}
.ed-serif-hero {
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: calc(64px * var(--xhs-scale, 1));
  font-weight: 900;
  line-height: 1.16;
  letter-spacing: -0.02em;
  color: var(--xhs-ink);
}
.ed-asym {
  display: grid;
  grid-template-columns: 0.34fr 0.66fr;
  gap: 36px;
  align-items: start;
}
.ed-dropquote {
  padding: 36px 0;
  border-top: 2px solid var(--xhs-ink);
  border-bottom: 1px solid var(--xhs-line);
  font-family: "Noto Serif SC", "Songti SC", Georgia, serif;
  font-size: calc(40px * var(--xhs-scale, 1));
  font-weight: 800;
  line-height: 1.42;
  color: var(--xhs-ink);
}
.ed-fig {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ed-fig img {
  width: 100%;
  max-height: 460px;
  object-fit: contain;
  border: 1px solid var(--xhs-line);
  background: var(--xhs-card);
  display: block;
}
.ed-fig-cap {
  font-size: 19px;
  color: var(--xhs-ink3);
  font-style: italic;
  line-height: 1.4;
}

.alpine-landscape {
  position: relative;
  min-height: 180px;
  overflow: hidden;
  background: #f5efde;
}
.alpine-landscape::before {
  content: "";
  position: absolute;
  inset: 0;
  background: #204e96;
  clip-path: polygon(0 82%, 24% 48%, 39% 64%, 79% 13%, 100% 40%, 100% 100%, 0 100%);
}
.alpine-landscape svg { position: relative; width: 100%; display: block; }

/* ── 6. 黑胶唱片 × 潮流 Zine 原语 (.vn-*) ── */
.vn-wm {
  position: absolute;
  top: 24px;
  right: -18px;
  z-index: 0;
  font: 900 210px/0.85 var(--xhs-mono);
  letter-spacing: -0.08em;
  color: var(--xhs-accent);
  opacity: 0.085;
  pointer-events: none;
  user-select: none;
}
.vn-sticker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 18px;
  background: var(--xhs-accent);
  color: #ffffff;
  font: 900 20px/1.1 var(--xhs-mono);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  transform: rotate(-2.4deg);
  box-shadow: 0 7px 0 rgba(0, 0, 0, 0.16);
}
.vn-ribbon {
  position: relative;
  padding: 20px 28px;
  margin: 18px 0;
  background: var(--xhs-accent);
  color: #ffffff;
  font-size: 26px;
  font-weight: 800;
  line-height: 1.4;
  transform: skewY(-1.8deg);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.12);
}
.vn-tape {
  display: inline-block;
  width: 128px;
  height: 26px;
  background: color-mix(in srgb, var(--xhs-tint) 78%, transparent);
  border: 1px dashed var(--xhs-accent-line);
  transform: rotate(-6deg);
}
.vn-polaroid {
  background: var(--xhs-card);
  padding: 16px 16px 48px;
  border: 1px solid var(--xhs-line);
  transform: rotate(-1.5deg);
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.16);
}
.vn-polaroid img {
  width: 100%;
  display: block;
  border-radius: 4px;
}
.vn-polaroid figcaption {
  margin-top: 14px;
  font-size: 19px;
  line-height: 1.4;
  color: var(--xhs-ink2);
  text-align: center;
}
.vn-eq {
  display: inline-flex;
  align-items: flex-end;
  gap: 5px;
  height: 30px;
}
.vn-eq i {
  display: block;
  width: 6px;
  border-radius: 3px;
  background: var(--xhs-accent);
}
.vn-eq i:nth-child(1) { height: 42%; }
.vn-eq i:nth-child(2) { height: 86%; }
.vn-eq i:nth-child(3) { height: 58%; }
.vn-eq i:nth-child(4) { height: 100%; }
.vn-eq i:nth-child(5) { height: 68%; }
.vn-bar-row {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 18px;
}
.vn-bar-track {
  display: flex;
  align-items: center;
  gap: 14px;
}
.vn-bar-fill {
  height: 44px;
  padding: 0 18px;
  border-radius: 4px;
  background: var(--xhs-accent);
  color: #ffffff;
  font: 800 22px/44px var(--xhs-mono);
  white-space: nowrap;
}
.vn-bar-fill.is-dark {
  background: var(--xhs-dark);
}
.vn-bar-fill.is-soft {
  background: var(--xhs-tint);
  color: var(--xhs-ink);
  border: 1px solid var(--xhs-accent-line);
}
.vn-spec-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  padding: 20px 24px;
  border-radius: 6px;
  background: var(--xhs-dark);
  color: #ffffff;
  font-family: var(--xhs-mono);
}
.vn-spec-strip, .vn-spec-strip * {
  color: #ffffff;
}
.vn-dark-top {
  background: var(--xhs-dark);
  color: #ffffff;
  padding: 52px 58px 64px;
  position: relative;
  overflow: hidden;
}
.vn-dark-top, .vn-dark-top * {
  color: #ffffff;
}
.vn-track {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 18px;
  padding: 14px 0;
  border-top: 1px solid var(--xhs-line);
  font-size: 22px;
}
${alpineCss}
`

function highlightHeadingHtml(text, hlClass = 'cd-hl') {
  const raw = String(text || '').trim()
  if (!raw) return ''
  const tokenRegex = /([A-Za-z0-9_+@.-]{2,}|「[^」]+」|\d+(?:\.\d+)?%|\d+\s*[个条步秒倍次张套])/g
  let lastIndex = 0
  let out = ''
  let match
  let highlightedCount = 0
  while ((match = tokenRegex.exec(raw)) !== null) {
    out += escapeHtml(raw.slice(lastIndex, match.index))
    if (highlightedCount < 2) {
      out += `<span class="${hlClass}">${escapeHtml(match[0])}</span>`
      highlightedCount += 1
    } else {
      out += escapeHtml(match[0])
    }
    lastIndex = match.index + match[0].length
  }
  out += escapeHtml(raw.slice(lastIndex))
  if (highlightedCount === 0 && raw.length >= 5) {
    const mid = Math.ceil(raw.length * 0.55)
    return `${escapeHtml(raw.slice(0, mid))}<span class="${hlClass}">${escapeHtml(raw.slice(mid))}</span>`
  }
  return out
}

function splitPipeParts(line) {
  return String(line || '')
    .split(/\s*[|｜]\s*/)
    .map(s => s.trim())
    .filter(Boolean)
}

export function buildImageFramingStyle(framing = {}) {
  const fit = ['cover', 'contain', 'fill'].includes(framing?.fit) ? framing.fit : 'cover'
  const posX = typeof framing?.posX === 'number' && Number.isFinite(framing.posX) ? Math.max(0, Math.min(100, Math.round(framing.posX))) : 50
  const posY = typeof framing?.posY === 'number' && Number.isFinite(framing.posY) ? Math.max(0, Math.min(100, Math.round(framing.posY))) : 50
  const zoom = typeof framing?.zoom === 'number' && Number.isFinite(framing.zoom) ? Math.max(50, Math.min(250, Math.round(framing.zoom))) : 100
  const panX = typeof framing?.panX === 'number' && Number.isFinite(framing.panX) ? Math.max(-400, Math.min(400, Math.round(framing.panX))) : 0
  const panY = typeof framing?.panY === 'number' && Number.isFinite(framing.panY) ? Math.max(-400, Math.min(400, Math.round(framing.panY))) : 0
  const parts = [
    `object-fit:${fit}`,
    `object-position:${posX}% ${posY}%`,
  ]
  if (zoom !== 100 || panX !== 0 || panY !== 0) {
    parts.push(`transform-origin:${posX}% ${posY}%`)
    parts.push(`transform:translate(${panX}px, ${panY}px) scale(${(zoom / 100).toFixed(2)})`)
  }
  return `${parts.join(';')};`
}

function formatEyebrow(index, badge, fallback) {
  const pageNo = String(index + 1).padStart(2, '0')
  const cleaned = String(badge || '')
    .replace(/^\s*(?:STEP\s*)?0?\d+\s*[·./|｜:-]\s*/i, '')
    .trim()
  return `${pageNo} / ${cleaned || fallback}`
}

function cleanBadgeText(badge, fallback) {
  const cleaned = String(badge || '')
    .replace(/^\s*(?:STEP\s*)?0?\d+\s*[·./|｜:-]\s*/i, '')
    .trim()
  return cleaned || fallback
}

function splitTitleAndBodyFromParts(parts, defaultPrefix, idx) {
  const cleanParts = parts.filter(Boolean)
  if (!cleanParts.length) {
    return { title: `${defaultPrefix} 0${idx + 1}`, body: '' }
  }
  if (/^(?:以前|现在|旧方案|新方案|传统|如今|Before|After)$/i.test(cleanParts[0]) && cleanParts.length >= 2) {
    if (cleanParts.length >= 3) {
      return { title: cleanParts[1], body: cleanParts.slice(2).join(' · ') }
    }
    const text = cleanParts[1]
    const commaMatch = /^([^，,：:—–-]{3,14})[，,：:—–-]\s*(.+)$/.exec(text)
    if (commaMatch) {
      return { title: commaMatch[1], body: commaMatch[2] }
    }
    return { title: text.slice(0, 12), body: text }
  }
  if (cleanParts.length >= 2) {
    return { title: cleanParts[0], body: cleanParts.slice(1).join(' · ') }
  }
  const single = cleanParts[0]
  const commaMatch = /^([^，,：:—–-]{3,14})[，,：:—–-]\s*(.+)$/.exec(single)
  if (commaMatch) {
    return { title: commaMatch[1], body: commaMatch[2] }
  }
  return { title: `${defaultPrefix} 0${idx + 1}`, body: single }
}

function renderImageTag(card, defaultFitOverride = null) {
  const imageUrl = sanitizeCardImageUrl(card?.imageUrl)
  if (!imageUrl) return ''
  const f = card?.imageFraming || {}
  const defaultFit = defaultFitOverride || (card?.kind === 'cover' ? 'cover' : 'contain')
  const fit = ['cover', 'contain', 'fill'].includes(f.fit) ? f.fit : defaultFit
  const posX = typeof f.posX === 'number' && Number.isFinite(f.posX) ? Math.max(0, Math.min(100, Math.round(f.posX))) : 50
  const posY = typeof f.posY === 'number' && Number.isFinite(f.posY) ? Math.max(0, Math.min(100, Math.round(f.posY))) : 50
  const zoom = typeof f.zoom === 'number' && Number.isFinite(f.zoom) ? Math.max(50, Math.min(250, Math.round(f.zoom))) : 100
  const panX = typeof f.panX === 'number' && Number.isFinite(f.panX) ? Math.max(-400, Math.min(400, Math.round(f.panX))) : 0
  const panY = typeof f.panY === 'number' && Number.isFinite(f.panY) ? Math.max(-400, Math.min(400, Math.round(f.panY))) : 0
  const styleStr = buildImageFramingStyle({ fit, posX, posY, zoom, panX, panY })
  return `<img class="cd-shot-img" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(card?.heading || '实拍配图')}" data-img-fit="${fit}" data-img-pos-x="${posX}" data-img-pos-y="${posY}" data-img-zoom="${zoom}" data-img-pan-x="${panX}" data-img-pan-y="${panY}" style="${styleStr}" />`
}

function renderImageOrSlot(card) {
  const imgTag = renderImageTag(card)
  if (!imgTag) return ''
  return `
    <div class="cd-shot-window" data-xhs-slot="image">
      <div class="cd-shot-bar">
        <span class="cd-shot-dot" style="background:#FF5F56"></span>
        <span class="cd-shot-dot" style="background:#FFBD2E"></span>
        <span class="cd-shot-dot" style="background:#27C93F"></span>
        <span class="cd-shot-label">实拍截图</span>
      </div>
      <div class="cd-shot-frame">
        ${imgTag}
      </div>
    </div>
  `
}

// ============================================================================
// 兜底合成器：按 8 种卡片类型合成互不相同的版式结构（当 AI 未提供自由 html 时使用）
// ============================================================================
function synthesizeCoverHtml(card, { total, author }) {
  const badge = cleanBadgeText(card.badge, '实测复盘')
  const lines = Array.isArray(card.lines) && card.lines.length ? card.lines : ['真实工作流拆解 | 全程干货可直接抄作业']
  const tags = Array.isArray(card.tags) && card.tags.length ? card.tags : ['核心实测', '避坑指南', '一键复用']
  const parsedLines = lines.map((l, i) => splitTitleAndBodyFromParts(splitPipeParts(l), '看点', i))
  const shotHtml = renderImageOrSlot(card)

  const heroMiddleHtml = shotHtml || `
    <div class="cd-card cd-grow" style="background:linear-gradient(180deg, var(--xhs-card) 0%, var(--xhs-tint) 100%); border-color:var(--xhs-accent-line);">
      <div class="cd-eyebrow-row" style="justify-content:space-between;">
        <span class="cd-section-tag is-accent">CORE WORKFLOW · 核心看点</span>
        <span class="cd-code-pill">${escapeHtml(`${total} 页完整拆解`)}</span>
      </div>
      <div style="display:flex; flex-direction:column; gap:16px; flex:1; justify-content:center;">
        ${parsedLines.map((item, idx) => `
          <div style="display:flex; align-items:center; gap:16px; padding:20px 24px; background:var(--xhs-card); border-radius:16px; border:1.5px solid var(--xhs-line);">
            <span class="cd-step-num">${idx + 1}</span>
            <div style="display:flex; flex-direction:column; gap:4px;">
              <strong style="font-size:calc(28px * var(--xhs-scale, 1)); font-weight:900; color:var(--xhs-ink);">${escapeHtml(item.title)}</strong>
              ${item.body ? `<span style="font-size:calc(22px * var(--xhs-scale, 1)); color:var(--xhs-ink2);">${escapeHtml(item.body)}</span>` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `

  return `
    <div class="cd-ribbon"></div>
    <div class="cd-header" style="margin-top:16px; gap:18px;">
      <div class="cd-eyebrow-row">
        <span class="cd-status-pill">实测笔记</span>
        <span class="cd-eyebrow-sub">${escapeHtml(badge)}</span>
      </div>
      <h1 class="cd-title-xl">${highlightHeadingHtml(card.heading || '核心实操复盘')}</h1>
      ${card.accent ? `<div style="font-size:calc(36px * var(--xhs-scale, 1)); font-weight:900; color:var(--xhs-accent); line-height:1.3;">${escapeHtml(card.accent)}</div>` : ''}
    </div>

    <div class="cd-main">
      <div class="cd-code-strip">
        ${tags.map(t => `<span class="cd-code-pill">${escapeHtml(t)}</span>`).join('')}
      </div>

      <div class="cd-dark-pill">
        <span>↓</span>
        <span>${escapeHtml(card.callout || parsedLines[0]?.title || '一套流程，打通全链路效率')}</span>
      </div>

      ${heroMiddleHtml}

      <div class="cd-outline-tags">
        ${tags.map(t => `<span class="cd-outline-tag">${escapeHtml(t)}</span>`).join('')}
      </div>
    </div>

    <div class="cd-cover-wave">
      <span class="cd-wave-meta">${escapeHtml(author ? `@${author} · 实测整理` : `共 ${total} 页高密度拆解`)}</span>
      <span class="cd-wave-cta">左滑看实测 →</span>
    </div>
  `
}

function synthesizeCompareHtml(card, { index, total, author }) {
  const rawLines = Array.isArray(card.lines) && card.lines.length
    ? card.lines
    : ['以前 | 手动来回复制粘贴，耗时费力', '现在 | 一键自动同步上下文，零返工']
  const parsed = rawLines.map(splitPipeParts)

  const beforeRows = []
  const afterRows = []
  parsed.forEach((parts, idx) => {
    const head = parts[0] || ''
    if (/^(?:以前|旧|传统|过去|Before|痛点)/i.test(head)) {
      beforeRows.push(parts)
    } else if (/^(?:现在|新|升级|如今|After|方案)/i.test(head)) {
      afterRows.push(parts)
    } else if (idx < Math.ceil(parsed.length / 2)) {
      beforeRows.push(parts)
    } else {
      afterRows.push(parts)
    }
  })
  if (!beforeRows.length && afterRows.length > 1) beforeRows.push(afterRows.shift())
  if (!afterRows.length && beforeRows.length > 1) afterRows.push(beforeRows.pop())

  const afterCols = Math.min(3, Math.max(1, afterRows.length))

  return `
    <div class="cd-header">
      <div class="cd-eyebrow">${escapeHtml(formatEyebrow(index, card.badge, '痛点对比'))}</div>
      <h2 class="cd-title">${highlightHeadingHtml(card.heading || '前后方案对比')}</h2>
      ${card.accent ? `<p class="cd-sub">${escapeHtml(card.accent)}</p>` : ''}
    </div>

    <div class="cd-main">
      <div class="cd-table-card">
        <div class="cd-eyebrow-row" style="justify-content:space-between;">
          <span class="cd-section-tag">以前 · 传统方式</span>
          <span class="cd-code-pill">BEFORE</span>
        </div>
        <table class="cd-table">
          <thead>
            <tr>
              <th>环节</th>
              <th>传统做法与痛点</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            ${beforeRows.map((parts, idx) => {
              const { title, body } = splitTitleAndBodyFromParts(parts, '痛点', idx)
              return `
                <tr>
                  <td class="is-bold">${escapeHtml(title)}</td>
                  <td>${escapeHtml(body || title)}</td>
                  <td><span class="cd-code-pill" style="color:#E11D48; background:#FFF1F0;">低效易错</span></td>
                </tr>
              `
            }).join('')}
          </tbody>
        </table>
        <div class="cd-alert-bar">
          <span>⚠️ 痛点总结：${escapeHtml(card.callout || beforeRows[0]?.slice(-1)[0] || '步骤割裂，大量精力浪费在重复搬运上')}</span>
        </div>
      </div>

      <div class="cd-flow-arrow">↓</div>

      <div class="cd-card cd-grow" style="background:var(--xhs-tint); border-color:var(--xhs-accent-line);">
        <div class="cd-eyebrow-row" style="justify-content:space-between;">
          <span class="cd-section-tag is-accent">现在 · 升级方案</span>
          <span class="cd-status-pill">● 效率拉满</span>
        </div>
        <div class="cd-dark-panel">
          <span class="cd-dark-panel-title">${escapeHtml(card.accent || card.heading || '全流程打通 · 一步到位')}</span>
          <span class="cd-dark-panel-tag">1 个入口统一调度</span>
        </div>
        <div class="cd-col-grid" style="--cols:${afterCols};">
          ${afterRows.map((parts, idx) => {
            const { title, body } = splitTitleAndBodyFromParts(parts, '核心升级', idx)
            return `
              <div class="cd-bento" style="justify-content:flex-start; gap:14px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                  <span class="cd-bento-title">${escapeHtml(title)}</span>
                  <span class="cd-status-pill" style="padding:3px 10px; font-size:17px;">✓ 已就绪</span>
                </div>
                <p class="cd-bento-body" style="flex:1;">${escapeHtml(body)}</p>
                <div style="padding-top:10px; border-top:1px dashed var(--xhs-line); font-size:18px; color:var(--xhs-accent); font-weight:800;">
                  ● 升级亮点 0${idx + 1}
                </div>
              </div>
            `
          }).join('')}
        </div>
      </div>
    </div>

    <div class="cd-footer">
      <span>${escapeHtml(author ? `@${author}` : '实测对比')}</span>
      <span>${index + 1} / ${total}</span>
    </div>
  `
}

function synthesizeMetricsHtml(card, { index, total, author }) {
  const rawLines = Array.isArray(card.lines) && card.lines.length
    ? card.lines
    : ['30s | 响应耗时 | 较传统方式缩短 90%', '0 次 | 返工次数 | 全链路一次跑通']
  const parsed = rawLines.map(splitPipeParts)
  const cols = Math.min(3, parsed.length)
  const rowCount = Math.ceil(parsed.length / 3)
  const itemsPerRow = Math.floor(parsed.length / rowCount)
  const extraRows = parsed.length % rowCount
  const shotHtml = renderImageOrSlot(card)

  return `
    <div class="cd-header">
      <div class="cd-eyebrow">${escapeHtml(formatEyebrow(index, card.badge, '实测数据'))}</div>
      <h2 class="cd-title">${highlightHeadingHtml(card.heading || '核心指标与实测表现')}</h2>
    </div>

    <div class="cd-main">
      <div class="cd-kv-grid">
        <div class="cd-kv-item">
          <span class="cd-kv-k">测评场景</span>
          <span class="cd-kv-v">${escapeHtml(card.heading || '真实工作流实测')}</span>
        </div>
        <div class="cd-kv-item">
          <span class="cd-kv-k">验证策略</span>
          <span class="cd-kv-v">${escapeHtml(card.accent || '端到端全链路实跑')}</span>
        </div>
        <div class="cd-kv-item">
          <span class="cd-kv-k">核心指标数</span>
          <span class="cd-kv-v">${parsed.length} 项关键数据对比</span>
        </div>
        <div class="cd-kv-item">
          <span class="cd-kv-k">实测状态</span>
          <span class="cd-kv-v" style="color:#15803D;">● 全部达标通过</span>
        </div>
      </div>

      ${shotHtml || `
        <div class="cd-card" style="padding:22px 26px;">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <span class="cd-code-pill">${escapeHtml(cleanBadgeText(card.badge, 'BENCHMARK · 实测看板'))}</span>
            <span class="cd-status-pill">● 实测数据记录</span>
          </div>
          <div style="display:grid; grid-template-columns:repeat(${cols}, minmax(0, 1fr)); gap:14px;">
            ${parsed.slice(0, cols).map(parts => `
              <div style="padding:14px 16px; border-radius:14px; background:var(--xhs-muted-bg); display:flex; flex-direction:column; gap:4px;">
                <span style="font-size:18px; color:var(--xhs-ink3); font-weight:700;">${escapeHtml(parts[1] || '指标项')}</span>
                <strong style="font-size:26px; color:var(--xhs-ink); font-weight:900;">${escapeHtml(parts[0] || '--')}</strong>
              </div>
            `).join('')}
          </div>
        </div>
      `}

      <div class="cd-col-grid cd-metrics-grid">
        ${parsed.map((parts, idx) => {
          const rowSize = idx < extraRows * (itemsPerRow + 1) ? itemsPerRow + 1 : itemsPerRow
          const num = parts[0] || `#${idx + 1}`
          const label = parts[1] || `关键指标 0${idx + 1}`
          const desc = parts[2] || parts[1] || '实测表现稳定'
          return `
            <div class="cd-bento" style="grid-column:span ${6 / rowSize}">
              <span class="cd-metric-label">${escapeHtml(label)}</span>
              <div class="cd-metric-num">${escapeHtml(num)}</div>
              <span class="cd-metric-sub">${escapeHtml(desc)}</span>
            </div>
          `
        }).join('')}
      </div>

      <div class="cd-col-grid" style="--cols:2;">
        <div class="cd-bento is-tint">
          <span class="cd-section-tag is-accent">核心突破</span>
          <div style="font-size:calc(27px * var(--xhs-scale, 1)); font-weight:900; color:var(--xhs-ink); line-height:1.3;">
            ${escapeHtml(parsed[0]?.[1] ? `${parsed[0][1]}：${parsed[0][0]}` : (card.accent || '关键指标显著跃升'))}
          </div>
          <p class="cd-bento-body">${escapeHtml(parsed[0]?.[2] || card.callout || '省去中间繁琐环节，直接拿到稳定结果')}</p>
        </div>
        <div class="cd-bento">
          <span class="cd-section-tag">实测体感</span>
          <div style="font-size:calc(27px * var(--xhs-scale, 1)); font-weight:900; color:var(--xhs-ink); line-height:1.3;">
            ${escapeHtml(card.callout || parsed[parsed.length - 1]?.[2] || '全程顺滑，无额外心智负担')}
          </div>
          <p class="cd-bento-body">个人实测记录，不同场景与配置下表现供参考</p>
        </div>
      </div>
    </div>

    <div class="cd-footer">
      <span>${escapeHtml(author ? `@${author}` : '实测数据')}</span>
      <span>${index + 1} / ${total}</span>
    </div>
  `
}

function synthesizeStepsHtml(card, { index, total, author }) {
  const rawLines = Array.isArray(card.lines) && card.lines.length
    ? card.lines
    : ['第一步 | 先明确输入与目标边界', '第二步 | 跑通最小闭环并检查输出', '第三步 | 固化成可复用的标准模板']
  const parsed = rawLines.map(splitPipeParts)
  const shotHtml = renderImageOrSlot(card)

  return `
    <div class="cd-header">
      <div class="cd-eyebrow">${escapeHtml(formatEyebrow(index, card.badge, '实操步骤'))}</div>
      <h2 class="cd-title">${highlightHeadingHtml(card.heading || '核心执行流程')}</h2>
      ${card.accent ? `<p class="cd-sub">${escapeHtml(card.accent)}</p>` : ''}
    </div>

    <div class="cd-main">
      ${shotHtml || `
        <div class="cd-table-card">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <span class="cd-section-tag">流程概览 · 执行流水</span>
            <span class="cd-status-pill">+ ${parsed.length} 步跑通</span>
          </div>
          <table class="cd-table">
            <thead>
              <tr>
                <th>阶段</th>
                <th>核心动作</th>
                <th>校验结果</th>
              </tr>
            </thead>
            <tbody>
              ${parsed.map((parts, idx) => `
                <tr>
                  <td><span class="cd-status-pill" style="padding:3px 12px; font-size:18px;">STEP 0${idx + 1}</span></td>
                  <td class="is-bold">${escapeHtml(parts[0] || `步骤 ${idx + 1}`)}</td>
                  <td class="is-muted">${escapeHtml(parts[1] || '验证通过')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}

      <div class="cd-step-list">
        ${parsed.map((parts, idx) => {
          const title = parts[0] || `步骤 0${idx + 1}`
          const desc = parts.slice(1).join(' · ')
          return `
            <div class="cd-step-item">
              <span class="cd-step-num">${idx + 1}</span>
              <div class="cd-step-content">
                <div class="cd-step-title">${escapeHtml(title)}</div>
                ${desc ? `<div class="cd-step-desc">${escapeHtml(desc)}</div>` : ''}
              </div>
            </div>
          `
        }).join('')}
      </div>

      ${card.callout ? `
        <div class="cd-callout">
          <div class="cd-callout-line">· ${escapeHtml(card.callout)}</div>
        </div>
      ` : ''}
    </div>

    <div class="cd-footer">
      <span>${escapeHtml(author ? `@${author}` : '流程拆解')}</span>
      <span>${index + 1} / ${total}</span>
    </div>
  `
}

function synthesizeGridHtml(card, { index, total, author }) {
  const rawLines = Array.isArray(card.lines) && card.lines.length
    ? card.lines
    : ['模块一 | 核心要点与边界说明', '模块二 | 关键机制与触发条件', '模块三 | 常见误区与避坑建议', '模块四 | 复用效果与落地收益']
  const parsed = rawLines.map(splitPipeParts)
  const shotHtml = renderImageOrSlot(card)

  return `
    <div class="cd-header">
      <div class="cd-eyebrow">${escapeHtml(formatEyebrow(index, card.badge, '核心矩阵'))}</div>
      <h2 class="cd-title">${highlightHeadingHtml(card.heading || '关键模块全览')}</h2>
      ${card.accent ? `<p class="cd-sub">${escapeHtml(card.accent)}</p>` : ''}
    </div>

    <div class="cd-main">
      ${shotHtml}

      <div class="cd-col-grid" style="--cols:2;">
        ${parsed.map((parts, idx) => {
          const title = parts[0] || `要点 0${idx + 1}`
          const desc = parts.slice(1).join(' · ')
          return `
            <div class="cd-bento">
              <span class="cd-accent-pill">0${idx + 1}</span>
              <div class="cd-bento-title is-ink" style="font-size:calc(31px * var(--xhs-scale, 1));">${escapeHtml(title)}</div>
              ${desc ? `<p class="cd-bento-body">${escapeHtml(desc)}</p>` : ''}
            </div>
          `
        }).join('')}
      </div>

      ${(card.callout || card.accent) ? `
        <div class="cd-callout">
          <div class="cd-callout-line">· ${escapeHtml(card.callout || card.accent)}</div>
        </div>
      ` : ''}
    </div>

    <div class="cd-footer">
      <span>${escapeHtml(author ? `@${author}` : '核心矩阵')}</span>
      <span>${index + 1} / ${total}</span>
    </div>
  `
}

function synthesizeListHtml(card, { index, total, author }) {
  const rawLines = Array.isArray(card.lines) && card.lines.length
    ? card.lines
    : ['要点一 | 明确前置条件与适用范围', '要点二 | 严格核对关键参数与配置', '要点三 | 上线前走一遍完整体检清单']
  const parsed = rawLines.map(splitPipeParts)
  const shotHtml = renderImageOrSlot(card)

  return `
    <div class="cd-header">
      <div class="cd-eyebrow">${escapeHtml(formatEyebrow(index, card.badge, '重点清单'))}</div>
      <h2 class="cd-title">${highlightHeadingHtml(card.heading || '必看核心清单')}</h2>
      ${card.accent ? `<p class="cd-sub">${escapeHtml(card.accent)}</p>` : ''}
    </div>

    <div class="cd-main">
      ${shotHtml}

      <div class="cd-step-list">
        ${parsed.map((parts, idx) => {
          const title = parts[0] || `要点 0${idx + 1}`
          const desc = parts.slice(1).join(' · ')
          return `
            <div class="cd-card" style="flex:1; flex-direction:row; align-items:center; gap:20px; padding:22px 26px;">
              <span class="cd-step-num">${idx + 1}</span>
              <div style="display:flex; flex-direction:column; gap:6px; flex:1;">
                <div style="font-size:calc(29px * var(--xhs-scale, 1)); font-weight:900; color:var(--xhs-ink); line-height:1.3;">${escapeHtml(title)}</div>
                ${desc ? `<div style="font-size:calc(23px * var(--xhs-scale, 1)); color:var(--xhs-ink2); line-height:1.45;">${escapeHtml(desc)}</div>` : ''}
              </div>
              <span class="cd-accent-pill">重点</span>
            </div>
          `
        }).join('')}
      </div>

      <div class="cd-callout">
        <div class="cd-callout-line">· ${escapeHtml(card.callout || card.accent || '建议收藏对照检查，避免遗漏关键细节')}</div>
      </div>
    </div>

    <div class="cd-footer">
      <span>${escapeHtml(author ? `@${author}` : '重点清单')}</span>
      <span>${index + 1} / ${total}</span>
    </div>
  `
}

function synthesizeQuoteHtml(card, { index, total, author }) {
  const rawLines = Array.isArray(card.lines) && card.lines.length
    ? card.lines
    : ['真正的效率提升，不是把旧流程做快，而是把不必要的传话彻底砍掉。']
  const mainQuote = rawLines[0] || ''
  const extraLines = rawLines.slice(1)
  const shotHtml = renderImageOrSlot(card)

  return `
    <div class="cd-header">
      <div class="cd-eyebrow">${escapeHtml(formatEyebrow(index, card.badge, '核心洞察'))}</div>
      <h2 class="cd-title">${highlightHeadingHtml(card.heading || '最戳痛点的一句话')}</h2>
    </div>

    <div class="cd-main">
      <div class="cd-card cd-grow" style="padding:38px 40px; border-left:8px solid var(--xhs-accent); justify-content:center; gap:24px;">
        <div style="font-size:84px; font-weight:900; color:var(--xhs-accent); line-height:0.75; opacity:0.32;">“</div>
        <div style="font-size:calc(44px * var(--xhs-scale, 1)); font-weight:900; color:var(--xhs-ink); line-height:1.38; letter-spacing:-0.015em;">
          ${highlightHeadingHtml(mainQuote)}
        </div>
        ${extraLines.map(line => `
          <div style="font-size:calc(30px * var(--xhs-scale, 1)); font-weight:700; color:var(--xhs-ink2); line-height:1.45;">
            ${escapeHtml(line)}
          </div>
        `).join('')}
      </div>

      ${shotHtml || `
        <div class="cd-col-grid" style="--cols:2; flex:0 0 auto;">
          <div class="cd-bento is-tint" style="padding:28px 30px; gap:14px;">
            <span class="cd-section-tag is-accent" style="font-size:calc(25px * var(--xhs-scale, 1));">为什么重要</span>
            <p class="cd-bento-body" style="color:var(--xhs-ink); font-weight:700; font-size:calc(26px * var(--xhs-scale, 1)); line-height:1.48;">
              ${escapeHtml(card.accent || '看清真正消耗精力的瓶颈，才能把好钢用在刀刃上')}
            </p>
          </div>
          <div class="cd-bento" style="padding:28px 30px; gap:14px;">
            <span class="cd-section-tag" style="font-size:calc(25px * var(--xhs-scale, 1));">落地启示</span>
            <p class="cd-bento-body" style="color:var(--xhs-ink); font-weight:700; font-size:calc(26px * var(--xhs-scale, 1)); line-height:1.48;">
              ${escapeHtml(card.callout || '先跑通最小闭环，再逐步沉淀成自己的自动化工具箱')}
            </p>
          </div>
        </div>
      `}

      ${card.callout ? `
        <div class="cd-callout">
          <div class="cd-callout-line">· ${escapeHtml(card.callout)}</div>
        </div>
      ` : ''}
    </div>

    <div class="cd-footer">
      <span>${escapeHtml(author ? `@${author}` : '金句提炼')}</span>
      <span>${index + 1} / ${total}</span>
    </div>
  `
}

function synthesizeEndHtml(card, { index, total, author }) {
  const pageNo = String(index + 1).padStart(2, '0')
  const rawLines = Array.isArray(card.lines) && card.lines.length
    ? card.lines
    : ['先收藏 | 下次实操时直接翻出来对照', '跑通闭环 | 按卡片顺序逐项验证', '欢迎交流 | 有问题评论区一起聊']
  const parsed = rawLines.map(splitPipeParts)

  return `
    <div class="cd-header">
      <div class="cd-eyebrow-row">
        <span class="cd-accent-pill">${escapeHtml(cleanBadgeText(card.badge, '写在最后'))}</span>
        <span class="cd-eyebrow-sub">${pageNo} / ${String(total).padStart(2, '0')}</span>
      </div>
      <h2 class="cd-title" style="font-size:calc(60px * var(--xhs-scale, 1));">${highlightHeadingHtml(card.heading || '直接拿走用的行动清单')}</h2>
      ${card.accent ? `<p class="cd-sub">${escapeHtml(card.accent)}</p>` : ''}
    </div>

    <div class="cd-main">
      <div style="display:flex; flex-direction:column; flex:1; justify-content:center; border-top:1px solid var(--xhs-line);">
        ${parsed.map((parts, idx) => {
          const title = parts[0] || `要点 0${idx + 1}`
          const desc = parts.slice(1).join(' · ')
          return `
            <div style="display:grid; grid-template-columns:84px 1fr; gap:18px; align-items:baseline; padding:26px 4px; border-bottom:1px solid var(--xhs-line);">
              <span style="font-family:var(--xhs-mono); font-size:32px; font-weight:800; color:var(--xhs-accent); line-height:1;">0${idx + 1}</span>
              <div style="display:flex; flex-direction:column; gap:6px;">
                <strong style="font-size:calc(29px * var(--xhs-scale, 1)); font-weight:900; color:var(--xhs-ink); line-height:1.3;">${escapeHtml(title)}</strong>
                ${desc ? `<p style="margin:0; font-size:calc(23px * var(--xhs-scale, 1)); color:var(--xhs-ink2); line-height:1.48;">${escapeHtml(desc)}</p>` : ''}
              </div>
            </div>
          `
        }).join('')}
      </div>

      ${card.callout ? `
        <div class="cd-callout" style="background:var(--xhs-tint); border-color:var(--xhs-accent-line);">
          <div class="cd-callout-line" style="color:var(--xhs-ink);">${escapeHtml(card.callout)}</div>
        </div>
      ` : ''}
    </div>

    <div class="cd-footer">
      <span>${escapeHtml(author ? `@${author}` : '全文完')}</span>
      <span>${index + 1} / ${total}</span>
    </div>
  `
}

export function resolveArtboardClassName() {
  return 'xhs-artboard'
}

export function buildCardStyleText({ customCss = '', pageCss = '' } = {}) {
  const parts = [XHS_ARTBOARD_CSS]
  const cleanDeck = sanitizeXhsCss(customCss, { maxChars: DERIVE_LIMITS.xhs.customCss })
  if (cleanDeck) parts.push(cleanDeck)
  const cleanPage = sanitizeXhsCss(pageCss, { maxChars: DERIVE_LIMITS.xhs.pageCss })
  if (cleanPage) parts.push(cleanPage)
  return parts.join('\n\n')
}

const ALPINE_KIT_RE = /瑞士山岳|山岳铁路|alpine railway/i

function synthesizeAlpineCardHtml(card, { index = 0, total = 1 } = {}) {
  const esc = escapeHtml
  const kind = card?.kind || 'list'
  const pageNo = `${String(index + 1).padStart(2, '0')} / ${String(Math.max(1, total)).padStart(2, '0')}`
  const heading = esc(card?.heading || '瑞士山岳实测')
  const badge = esc(card?.badge || (kind === 'cover' ? 'ALPINE FIELD TEST' : `第 ${index + 1} 站`))
  const accent = esc(card?.accent || '')
  const callout = esc(card?.callout || '')
  const lines = Array.isArray(card?.lines) ? card.lines.map(l => String(l || '').trim()).filter(Boolean) : []
  const tags = Array.isArray(card?.tags) ? card.tags.map(t => String(t || '').trim()).filter(Boolean).slice(0, 3) : []
  const imgUrl = typeof card?.imageUrl === 'string' ? card.imageUrl.trim() : ''
  const splitLine = (line, fallbackTitle) => {
    const parts = line.split(/[：:|｜]/).map(s => s.trim()).filter(Boolean)
    return parts.length > 1
      ? { title: parts[0], desc: parts.slice(1).join(' · ') }
      : { title: fallbackTitle, desc: line }
  }
  const panoSvg = `<svg class="p2-pano" viewBox="0 0 1080 500"><rect width="1080" height="500" fill="var(--alpine-sky)" /><path d="M0 500 L0 330 L260 150 L470 300 L730 60 L1080 250 L1080 500 Z" fill="var(--alpine-blue)" /><path d="M470 300 L730 60 L860 160 L1080 250 L1080 500 L640 500 Z" fill="var(--xhs-dark)" opacity="0.28" /><path d="M690 108 L730 60 L800 128 L768 152 L742 118 L716 152 Z" fill="var(--alpine-sky)" /><path d="M226 180 L260 150 L298 182 L276 196 L258 172 L238 198 Z" fill="var(--alpine-sky)" /><path d="M40 440 L1040 90" stroke="var(--alpine-rail)" stroke-width="5" fill="none" /><circle cx="40" cy="440" r="11" fill="var(--alpine-sky)" stroke="var(--alpine-rail)" stroke-width="5" /><circle cx="520" cy="272" r="9" fill="var(--alpine-sky)" stroke="var(--alpine-rail)" stroke-width="4" /><circle cx="860" cy="153" r="9" fill="var(--alpine-sky)" stroke="var(--alpine-rail)" stroke-width="4" /></svg>`

  if (kind === 'cover') {
    const rawHeading = String(card?.heading || '瑞士山岳海报').trim()
    const hLen = rawHeading.length
    const splitAt = hLen > 7 ? Math.ceil(hLen * 0.45) : hLen
    const t1 = esc(rawHeading.slice(0, splitAt))
    const t2 = esc(rawHeading.slice(splitAt))
    const t1Size = hLen <= 10 ? 54 : hLen <= 16 ? 46 : 40
    const t2Size = hLen <= 10 ? 92 : hLen <= 16 ? 74 : 60
    const bulletHtml = (lines.length ? lines.slice(0, 3) : [accent || '从山脚到山顶，一站一站看实测']).map(
      line => `<div class="p1-line"><i></i>${esc(line)}</div>`,
    ).join('')
    const tagsHtml = (tags.length ? tags : ['实测', '复盘']).map(t => `<span>${esc(t)}</span>`).join('')
    return `<div class="ap-layout p1-scene">
<svg viewBox="0 0 1080 1440">
<rect width="1080" height="1440" fill="var(--alpine-sky)" />
<path d="M0,1440 L0,1180 L240,1000 L460,1100 L720,840 L960,700 L1080,560 L1080,1440 Z" fill="var(--alpine-far)" opacity="0.45" />
<path d="M0,1440 L0,1080 L260,840 L480,920 L700,640 L900,560 L1080,320 L1080,1440 Z" fill="var(--alpine-blue)" />
<path d="M210,880 L260,840 L312,884 L286,878 L296,908 L264,884 L238,908 Z" fill="var(--alpine-sky)" />
<path d="M648,682 L700,640 L754,684 L726,678 L738,710 L702,684 L674,712 Z" fill="var(--alpine-sky)" />
<path d="M1024,366 L1080,320 L1080,420 L1052,392 L1036,420 Z" fill="var(--alpine-sky)" />
<circle cx="940" cy="1030" r="160" fill="none" stroke="var(--alpine-sky)" stroke-opacity="0.16" stroke-width="2" />
<circle cx="940" cy="1030" r="230" fill="none" stroke="var(--alpine-sky)" stroke-opacity="0.11" stroke-width="2" />
<line x1="-20" y1="820" x2="1100" y2="460" stroke="var(--alpine-rail)" stroke-width="6" />
<line x1="-20" y1="832" x2="1100" y2="472" stroke="var(--alpine-rail)" stroke-width="2" opacity="0.55" />
<circle cx="60" cy="794" r="14" fill="var(--alpine-sky)" stroke="var(--alpine-rail)" stroke-width="6" />
<g><line x1="620" y1="614" x2="620" y2="656" stroke="var(--alpine-rail)" stroke-width="5" /><rect x="592" y="656" width="56" height="42" rx="8" fill="var(--alpine-rail)" /><rect x="602" y="666" width="16" height="14" rx="2" fill="var(--alpine-sky)" /><rect x="622" y="666" width="16" height="14" rx="2" fill="var(--alpine-sky)" /></g>
</svg>
<div class="p1-head"><span class="p1-badge">${badge}</span><span class="p1-no">NO.${pageNo}</span></div>
<div class="p1-hero"><span class="p1-kicker">ALPINE FIELD REPORT</span><h1 class="p1-title"><span class="t1" style="font-size:${t1Size}px">${t1}</span>${t2 ? `<span class="t2" style="font-size:${t2Size}px">${t2}</span>` : ''}</h1>${accent ? `<div class="p1-accent"><u>${accent}</u></div>` : ''}</div>
<div class="p1-foot"><div class="p1-lines">${bulletHtml}</div><div class="p1-bottom"><span class="p1-callout">${callout || '沿缆车线，一站一站看'}</span><span class="p1-tags">${tagsHtml}</span></div></div>
</div>`
  }

  if (kind === 'steps') {
    const stations = (lines.length ? lines.slice(0, 3) : ['起点准备', '过程执行', '结果验收']).map((line, i) => {
      const { title, desc } = splitLine(line, `步骤 ${i + 1}`)
      return `<div class="p3-st"><span class="p3-no">ST.${String(i + 1).padStart(2, '0')}</span><h3>${esc(title)}</h3><p>${esc(desc)}</p></div>`
    }).join('')
    const mediaHtml = imgUrl
      ? `<div class="p3-shot cd-shot-window" data-xhs-slot="image"><img class="cd-shot-img" src="${esc(imgUrl)}" alt="${heading}" /></div>`
      : panoSvg
    return `<div class="ap-layout cd-header p3-head"><span class="p3-badge">${badge}</span><span class="p3-pageno">${pageNo}</span></div>
<div class="cd-main p3-main"><h1 class="ap-heavy p3-title">${heading}</h1>${mediaHtml}${accent ? `<p class="p3-cap">${accent}</p>` : ''}<div class="p3-route"><div class="p3-rail"><svg viewBox="0 0 1000 56"><line x1="8" y1="50" x2="992" y2="8" stroke="var(--alpine-rail)" stroke-width="3" /><polygon points="992,6 966,2 973,17" fill="var(--alpine-rail)" /></svg><i class="p3-dot p3-d1"></i><i class="p3-dot p3-d2"></i><i class="p3-dot p3-d3"></i></div><div class="p3-stations">${stations}</div></div></div>
<div class="cd-footer p3-foot"><hr class="ap-hairline" /><div class="p3-footrow"><b>${callout || heading}</b><span>${pageNo}</span></div></div>`
  }

  if (kind === 'metrics') {
    const numMatch = String(card?.accent || card?.heading || '').match(/([\d.,]+)\s*(?:→|->|到)\s*([\d.,]+)\s*([^\s，。]*)/)
    const bigHtml = numMatch
      ? `<span class="n from">${esc(numMatch[1])}</span><span class="p4-arrow">→</span><span class="n">${esc(numMatch[2])}</span>${numMatch[3] ? `<span class="unit">${esc(numMatch[3])}</span>` : ''}`
      : `<span class="n">${esc((String(card?.accent || '').match(/[\d.,]+[%万千秒分小时倍个条次]?/) || [pageNo.split('/')[0].trim()])[0])}</span>`
    const rowsHtml = (lines.length ? lines.slice(0, 3) : ['核心实测数据']).map((line, i) => {
      const { title, desc } = splitLine(line, `指标 ${i + 1}`)
      return `<div class="p4-row"><span class="k">${esc(title)}</span><span class="v">${esc(desc)}</span></div>`
    }).join('')
    return `<div class="ap-layout p4-wrap">
<div class="p4-top"><div class="p4-route"><span class="ap-station">${badge}</span><span class="p4-km">${pageNo}</span></div><hr class="ap-hairline p4-hair" /></div>
<div class="p4-main"><div class="p4-left"><p class="p4-lead">${heading}${accent ? ` · <strong>${accent}</strong>` : ''}</p><div class="p4-big">${bigHtml}</div><svg class="p4-under" viewBox="0 0 300 14"><path d="M2 9 Q 75 2 150 8 T 298 6" fill="none" stroke="var(--alpine-rail)" stroke-width="5" stroke-linecap="round" /></svg><div class="p4-rows">${rowsHtml}</div></div><div class="p4-right"><svg viewBox="0 0 380 560" width="100%" style="display:block"><polygon points="0,560 380,120 380,560" fill="var(--alpine-blue)" /><polygon points="380,120 380,238 296,258 258,198 322,196" fill="var(--alpine-sky)" /><path d="M60 560 Q 150 430 250 380" fill="none" stroke="var(--alpine-sky)" stroke-opacity="0.3" stroke-width="2" /><line x1="10" y1="500" x2="372" y2="150" stroke="var(--alpine-rail)" stroke-width="5" /><circle cx="210" cy="310" r="13" fill="var(--alpine-sky)" stroke="var(--alpine-rail)" stroke-width="5" /></svg></div></div>
<div class="p4-footer"><span class="ap-station">${badge}</span><span class="p4-foot-txt">${callout || heading}</span></div>
</div>`
  }

  if (kind === 'quote') {
    const factsHtml = (lines.length ? lines.slice(0, 3) : ['核心判断', '长期价值']).map((line, i) => {
      const { title, desc } = splitLine(line, `0${i + 1}`)
      return `<div class="p5-fact"><div class="p5-num">${esc(title)}</div><div class="p5-lab">${esc(desc)}</div></div>`
    }).join('')
    return `<div class="ap-layout p5-wrap">
<div class="cd-header p5-head"><span class="ap-station">${badge}</span><span class="p5-no">${String(index + 1).padStart(2, '0')}</span></div>
<div class="cd-main p5-main"><div class="p5-qmark">“</div><div class="p5-quote">${heading}</div>${accent ? `<div class="p5-flip">${accent}</div>` : ''}${callout ? `<div class="p5-sub">${callout}</div>` : ''}</div>
<div class="p5-facts">${factsHtml}</div>
<div class="p5-foot"><i></i><span>${callout || badge}</span></div>
<div class="p5-slope"><svg width="1080" height="390" viewBox="0 0 1080 390" style="display:block"><polygon points="200,390 920,0 1080,0 1080,390" fill="var(--alpine-blue)" /><polygon points="920,0 1080,0 1080,58 866,120" fill="var(--alpine-sky)" /><path d="M660,390 Q716,264 856,162" fill="none" stroke="var(--alpine-sky)" stroke-opacity="0.3" stroke-width="2" /><line x1="0" y1="300" x2="1080" y2="66" stroke="var(--alpine-rail)" stroke-width="5" /><circle cx="606" cy="177" r="7" fill="var(--alpine-rail)" /></svg></div>
</div>`
  }

  if (kind === 'grid') {
    const cellsHtml = (lines.length ? lines.slice(0, 4) : ['模块一', '模块二', '模块三', '模块四']).map((line, i) => {
      const { title, desc } = splitLine(line, `维度 ${i + 1}`)
      return `<div class="p6-item"><div class="p6-num">${String(i + 1).padStart(2, '0')}</div><div class="p6-t">${esc(title)}</div><p class="p6-d">${esc(desc)}</p></div>`
    }).join('')
    return `<div class="ap-layout p6-wrap">
<div class="p6-mtn"></div><div class="p6-snow"></div><div class="ap-contour p6-c1"></div><div class="ap-contour p6-c2"></div>
<div class="cd-header p6-head"><span class="ap-station">${badge}</span><h1 class="p6-h">${heading}</h1></div>
<div class="cd-main p6-main"><svg class="p6-cable" viewBox="0 0 936 148" fill="none"><line x1="0" y1="118" x2="936" y2="26" stroke="var(--alpine-rail)" stroke-width="6" /></svg><div class="p6-grid">${cellsHtml}</div></div>
<div class="cd-footer p6-foot"><span>${callout || badge}</span><span class="p6-next">${pageNo}</span></div>
</div>`
  }

  if (kind === 'compare') {
    const leftRaw = lines[0] || '传统方案与痛点'
    const rightRaw = lines[1] || '升级后的实测表现'
    const left = splitLine(leftRaw, '以前')
    const right = splitLine(rightRaw, '现在')
    const mediaHtml = imgUrl
      ? `<div class="p8-shot cd-shot-window" data-xhs-slot="image"><img class="cd-shot-img" src="${esc(imgUrl)}" alt="${heading}" /></div>`
      : panoSvg
    return `<div class="ap-layout p8-cmp">
<div class="cd-header p8-head"><span class="ap-station">${badge}</span><span class="p3-pageno">${pageNo}</span></div>
<div class="cd-main p8-main"><h1 class="ap-heavy p8-title">${heading}</h1>${accent ? `<p class="p8-sub">${accent}</p>` : ''}${mediaHtml}<div class="ap-pair"><section class="ap-cmp-col"><span class="ap-cmp-tag">BEFORE</span><h3>${esc(left.title)}</h3><p>${esc(left.desc)}</p></section><section class="ap-cmp-col is-after"><span class="ap-cmp-tag">AFTER</span><h3>${esc(right.title)}</h3><p>${esc(right.desc)}</p></section></div></div>
<div class="cd-footer p8-foot"><hr class="ap-hairline" /><div class="p3-footrow"><b>${callout || heading}</b><span>${pageNo}</span></div></div>
</div>`
  }

  if (kind === 'end') {
    const itemsHtml = (lines.length ? lines.slice(0, 4) : ['把经验沉淀下来，下一次直接复用']).map(
      (line, i) => `<div class="p7-item"><div class="p7-no">${String(i + 1).padStart(2, '0')}</div><div class="p7-txt">${esc(line)}</div></div>`,
    ).join('')
    return `<div class="ap-layout p7-wrap">
<div class="p7-mountain"><svg viewBox="0 0 1080 470"><path d="M0 470 L0 318 L150 220 L330 292 L540 92 L760 258 L930 158 L1080 268 L1080 470 Z" fill="var(--alpine-blue)" opacity="0.95" /><path d="M540 92 L608 158 L566 142 L760 258 L690 232 Z" fill="var(--alpine-sky)" opacity="0.97" /><path d="M-20 118 C 230 38, 430 28, 560 66" fill="none" stroke="var(--alpine-rail)" stroke-width="7" stroke-linecap="round" /><circle cx="560" cy="66" r="12" fill="var(--alpine-sky)" stroke="var(--alpine-rail)" stroke-width="7" /><rect x="598" y="48" width="54" height="38" rx="8" fill="var(--alpine-rail)" /><rect x="610" y="57" width="30" height="17" rx="4" fill="var(--alpine-sky)" opacity="0.94" /></svg></div>
<div class="cd-header p7-head"><div class="p7-badge">${badge}</div><div class="p7-page">${pageNo}</div></div>
<div class="cd-main p7-main"><div class="p7-kicker">SUMMIT · 结论</div><h1 class="p7-title">${heading}</h1>${accent ? `<p class="p7-sub">${accent}</p>` : ''}<div class="p7-list">${itemsHtml}</div></div>
<div class="cd-footer p7-foot"><div class="p7-call">${callout || '觉得有收获，欢迎点赞收藏'}</div><div class="p7-end"><i></i>登顶完结</div></div>
</div>`
  }

  const rowsHtml = (lines.length ? lines.slice(0, 4) : [accent || '实测核心要点']).map((line, i) => {
    const { title, desc } = splitLine(line, `要点 ${i + 1}`)
    return `<div class="p2-row"><span class="p2-num">${String(i + 1).padStart(2, '0')}</span><span class="p2-name">${esc(title)}</span><span class="p2-desc">${esc(desc)}</span></div>`
  }).join('')
  const shotHtml = imgUrl
    ? `<div class="p2-shot"><div class="cd-shot-window" data-xhs-slot="image"><img class="cd-shot-img" src="${esc(imgUrl)}" alt="${heading}" /></div></div>`
    : ''
  return `<div class="ap-layout cd-header p2-head"><div class="ap-tag p2-badge"><span class="ap-station">${badge} · ${pageNo}</span></div><h1 class="ap-heavy p2-title">${heading}</h1>${accent ? `<p class="p2-sub">${accent}</p>` : ''}</div>
${panoSvg}
<div class="cd-main p2-main"><div class="p2-route"><div class="p2-rows">${rowsHtml}</div>${shotHtml}</div></div>
<div class="cd-footer p2-foot"><hr class="ap-hairline" /><div class="p2-call"><span class="ap-station">${badge}</span><span>${callout || pageNo}</span></div></div>`
}

export function synthesizeCardHtml(card, opts = {}) {
  const kind = card?.kind || 'list'
  const index = opts.index ?? 0
  const total = opts.total ?? 1
  const author = opts.author ?? ''
  const ctx = { index, total, author }
  if (ALPINE_KIT_RE.test(String(opts.designPrompt || ''))) {
    return synthesizeAlpineCardHtml(card, ctx).trim()
  }

  switch (kind) {
    case 'cover':
      return synthesizeCoverHtml(card, ctx).trim()
    case 'compare':
      return synthesizeCompareHtml(card, ctx).trim()
    case 'metrics':
      return synthesizeMetricsHtml(card, ctx).trim()
    case 'steps':
      return synthesizeStepsHtml(card, ctx).trim()
    case 'grid':
      return synthesizeGridHtml(card, ctx).trim()
    case 'quote':
      return synthesizeQuoteHtml(card, ctx).trim()
    case 'end':
      return synthesizeEndHtml(card, ctx).trim()
    case 'list':
    default:
      return synthesizeListHtml(card, ctx).trim()
  }
}

export function ensureCardHtml(card, opts = {}) {
  const custom = sanitizeXhsCardHtml(card?.html)
  if (custom) return custom
  return synthesizeCardHtml(card, opts)
}
