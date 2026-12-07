// client/canvas-model.js
// 画布标注的纯状态机：图层增删改、编号、撤销栈、命中测试。坐标一律是原图像素。
export const ANNOTATION_COLORS = ['#C9643E', '#1B1A17', '#FFFFFF']
const HISTORY_LIMIT = 100
let seq = 0
const newLayerId = () => `l_${Date.now().toString(36)}${(seq++).toString(36)}`

export function defaultsFor(width, height) {
  const short = Math.min(width, height)
  return { stroke: Math.max(3, Math.round(short / 240)), r: Math.max(14, Math.round(short / 36)), size: Math.max(18, Math.round(short / 22)) }
}

export function createCanvasState({ width, height, layers = [] }) {
  return { width, height, defaults: defaultsFor(width, height), layers, selectedId: null, color: ANNOTATION_COLORS[0], past: [], future: [], pendingSnapshot: null }
}

export function nextLabelNumber(layers) {
  return layers.filter(layer => layer.type === 'label').reduce((max, layer) => Math.max(max, layer.n), 0) + 1
}

function withLayer(state, layer) {
  const d = state.defaults
  const color = layer.color ?? state.color
  if (layer.type === 'rect' || layer.type === 'arrow') return { stroke: d.stroke, ...layer, color }
  if (layer.type === 'label') return { r: d.r, n: nextLabelNumber(state.layers), ...layer, color }
  if (layer.type === 'text') return { size: d.size, weight: 600, text: '', ...layer, color }
  throw new Error(`unknown layer type ${layer.type}`)
}

function record(state) {
  return { past: [...state.past, state.layers].slice(-HISTORY_LIMIT), future: [] }
}

export function canvasReducer(state, action) {
  if (action.type === '__init') return action.state
  if (!state) return state
  switch (action.type) {
    case 'add': {
      const layer = { id: newLayerId(), ...withLayer(state, action.layer) }
      return { ...state, ...record(state), layers: [...state.layers, layer], selectedId: layer.id }
    }
    case 'update': {
      const layers = state.layers.map(layer => (layer.id === action.id ? { ...layer, ...action.patch } : layer))
      const selectedId = action.patch?.hidden && state.selectedId === action.id ? null : state.selectedId
      if (action.transient) return { ...state, layers, selectedId, pendingSnapshot: state.pendingSnapshot ?? state.layers }
      return { ...state, ...record(state), layers, selectedId }
    }
    case 'toggle-all-hidden': {
      const hidden = Boolean(action.hidden)
      const layers = state.layers.map(layer => ({ ...layer, hidden }))
      return { ...state, ...record(state), layers, selectedId: hidden ? null : state.selectedId }
    }
    case 'commit': {
      if (!state.pendingSnapshot) return state
      return { ...state, past: [...state.past, state.pendingSnapshot].slice(-HISTORY_LIMIT), future: [], pendingSnapshot: null }
    }
    case 'commit-text': {
      const layer = state.layers.find(item => item.id === action.id)
      if (layer?.type === 'text' && !layer.text.trim()) {
        return { ...state, layers: state.layers.filter(item => item.id !== action.id), selectedId: null, past: state.past.slice(0, -1) }
      }
      return state
    }
    case 'remove':
      return { ...state, ...record(state), layers: state.layers.filter(layer => layer.id !== action.id), selectedId: state.selectedId === action.id ? null : state.selectedId }
    case 'select':
      return { ...state, selectedId: action.id }
    case 'color': {
      const next = { ...state, color: action.color }
      if (!state.selectedId) return next
      return canvasReducer(next, { type: 'update', id: state.selectedId, patch: { color: action.color } })
    }
    case 'undo': {
      if (!state.past.length) return state
      return { ...state, layers: state.past.at(-1), past: state.past.slice(0, -1), future: [state.layers, ...state.future], selectedId: null }
    }
    case 'redo': {
      if (!state.future.length) return state
      return { ...state, layers: state.future[0], future: state.future.slice(1), past: [...state.past, state.layers], selectedId: null }
    }
    default:
      return state
  }
}

export function hitTest(layers, x, y, slop = 8) {
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i]
    if (layer.hidden) continue
    if (layer.type === 'rect') {
      const inside = x >= layer.x - slop && x <= layer.x + layer.w + slop && y >= layer.y - slop && y <= layer.y + layer.h + slop
      const deep = x > layer.x + slop && x < layer.x + layer.w - slop && y > layer.y + slop && y < layer.y + layer.h - slop
      if (inside && !deep) return layer
    } else if (layer.type === 'label') {
      if (Math.hypot(x - layer.x, y - layer.y) <= layer.r + slop) return layer
    } else if (layer.type === 'arrow') {
      const { x1, y1, x2, y2 } = layer
      const len = Math.hypot(x2 - x1, y2 - y1) || 1
      const t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / (len * len)))
      if (Math.hypot(x - (x1 + t * (x2 - x1)), y - (y1 + t * (y2 - y1))) <= layer.stroke + slop) return layer
    } else if (layer.type === 'text') {
      const width = layer.text.length * layer.size * 0.95
      if (x >= layer.x - slop && x <= layer.x + width + slop && y >= layer.y - layer.size - slop && y <= layer.y + slop) return layer
    }
  }
  return null
}
