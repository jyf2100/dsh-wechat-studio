// client/image-canvas.jsx
// 全屏暗房画布：标注（框选 / 箭头 / 编号 / 文字）、AI 局部重绘（画笔/矩形 mask）、整图改写、前后对比与版本链。
import React from 'react'
import { brushRadius, maskDataUrl, paintStrokes } from './canvas-mask.js'
import { ANNOTATION_COLORS, canvasReducer, createCanvasState, hitTest } from './canvas-model.js'
import { drawLayers, drawSelection, flattenToPng } from './canvas-render.js'
import { cardKind, KIND_LABELS } from './library-model.js'
import { apiUrl } from './runtime.js'
import { confirmAction, libraryPost, postJson, setState, toast, uploadLibraryImage, useStudio } from './state.js'

const TOOLS = [
  { id: 'select', label: '选择', key: 'V' },
  { id: 'rect', label: '框选', key: 'R' },
  { id: 'arrow', label: '箭头', key: 'A' },
  { id: 'label', label: '编号', key: 'N' },
  { id: 'text', label: '文字', key: 'T' },
]

const REWRITE_PRESETS = ['换成水彩', '改成冷色调', '去掉画面里的文字']

const ORIGIN_LABELS = {
  snapshot: '原图',
  generate: '文生图',
  img2img: '图生图',
  upload: '上传',
  refine: '标注精修',
  inpaint: '局部重绘',
  rewrite: '整图改写',
}

const MAX_ANNOTATIONS = 200

function bindingMatchesLead(binding, lead) {
  if (!lead) return false
  if (lead.kind === 'body') return Boolean(binding.appliedUrl && binding.appliedUrl === lead.url)
  if (lead.kind === 'inline') return Boolean(binding.appliedAssetId && binding.appliedAssetId === lead.ref?.assetId)
  if (lead.kind === 'cover') {
    const boundId = binding.appliedImageId || binding.imageId
    return Boolean(boundId && boundId === lead.ref?.imageId)
  }
  return false
}

function resolveInitialAsset(card) {
  if (card.lead?.kind === 'asset') return card.lead
  const targets = card.lead?.kind === 'cover' ? ['apply', 'cover'] : ['apply']
  let best = null
  let bestAt = ''
  for (const item of card.versions ?? []) {
    if (item.kind !== 'asset') continue
    for (const binding of item.bindings ?? []) {
      if (!targets.includes(binding.target)) continue
      if (!bindingMatchesLead(binding, card.lead)) continue
      const at = String(binding.at ?? item.createdAt ?? '')
      if (!best || at >= bestAt) {
        best = item
        bestAt = at
      }
    }
  }
  return best
}

export function ImageCanvas({ card, initialEdit = null, onClose }) {
  const library = useStudio(s => s.library)
  const cloudinaryReady = Boolean(useStudio(s => s.data?.cloudinaryReady))
  const confirmOpen = Boolean(useStudio(s => s.confirmDialog))
  const initialAsset = React.useMemo(() => {
    if (initialEdit?.assetId) {
      const matched = (card.versions ?? []).find(item => item.kind === 'asset' && item.ref?.assetId === initialEdit.assetId)
      if (matched) return matched
      return { kind: 'asset', ref: { kind: 'asset', assetId: initialEdit.assetId }, baseAssetId: initialEdit.assetId, annotations: [] }
    }
    return resolveInitialAsset(card)
  }, [card, initialEdit])
  const [assetId, setAssetId] = React.useState(initialAsset ? initialAsset.ref.assetId : null)
  const [baseAssetId, setBaseAssetId] = React.useState(initialAsset ? (initialAsset.baseAssetId || initialAsset.ref.assetId) : null)
  const [image, setImage] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [tool, setTool] = React.useState('rect')
  const [state, dispatch] = React.useReducer(canvasReducer, null)
  const [tab, setTab] = React.useState(initialEdit?.mode === 'inpaint' || initialEdit?.mode === 'rewrite' ? initialEdit.mode : 'annotate')
  const [saving, setSaving] = React.useState(false)
  const [applyingId, setApplyingId] = React.useState(null)
  const [textDraft, setTextDraft] = React.useState(null)

  // Phase 4: AI 局部重绘 / 整图改写 / 对比状态
  const [strokes, setStrokes] = React.useState([])
  const [restoredMask, setRestoredMask] = React.useState(initialEdit?.mode === 'inpaint' ? (initialEdit.mask || null) : null)
  const [restoredMaskImg, setRestoredMaskImg] = React.useState(null)
  const [maskMode, setMaskMode] = React.useState('brush')
  const [brushScale, setBrushScale] = React.useState(1)
  const [instruction, setInstruction] = React.useState(initialEdit?.instruction || '')
  const [activeJobMeta, setActiveJobMeta] = React.useState(null)
  const [submittingEdit, setSubmittingEdit] = React.useState(false)
  const [compare, setCompare] = React.useState(null)
  const [applyPop, setApplyPop] = React.useState(null)

  const rootRef = React.useRef(null)
  const popRef = React.useRef(null)
  const overlayRef = React.useRef(null)
  const maskCanvasRef = React.useRef(null)
  const compareBoardRef = React.useRef(null)
  const textInputRef = React.useRef(null)
  const drag = React.useRef(null)
  const maskDrag = React.useRef(null)
  const compareDrag = React.useRef(false)

  const rawChainItems = React.useMemo(() => {
    const items = (library?.items ?? []).filter(item => item.chainKey === card.chainKey)
    return items.length ? items : card.versions
  }, [library, card])

  const liveLead = React.useMemo(
    () => rawChainItems.find(item => item.inUse) ?? card.lead,
    [rawChainItems, card.lead],
  )

  const chainItems = React.useMemo(() => {
    const assets = rawChainItems
      .filter(item => item.kind === 'asset')
      .sort((a, b) => Number(b.origin === 'snapshot') - Number(a.origin === 'snapshot') || String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')))
    return assets.length ? assets : rawChainItems
  }, [rawChainItems])

  const liveAssetId = React.useMemo(() => {
    if (!liveLead) return null
    if (liveLead.kind === 'asset') return liveLead.ref?.assetId ?? null
    const targets = liveLead.kind === 'cover' ? ['apply', 'cover'] : ['apply']
    let best = null
    let bestAt = ''
    for (const item of chainItems) {
      if (item.kind !== 'asset') continue
      for (const binding of item.bindings ?? []) {
        if (!targets.includes(binding.target)) continue
        if (!bindingMatchesLead(binding, liveLead)) continue
        const at = String(binding.at ?? item.createdAt ?? '')
        if (!best || at >= bestAt) {
          best = item
          bestAt = at
        }
      }
    }
    if (best) return best.ref.assetId
    const snap = chainItems.find(item => item.origin === 'snapshot')
    return snap ? snap.ref.assetId : null
  }, [chainItems, liveLead])

  const activeJob = React.useMemo(
    () => (activeJobMeta?.id ? (library?.jobs ?? []).find(job => job.id === activeJobMeta.id) ?? null : null),
    [library, activeJobMeta],
  )

  const canApplyChain = !String(card.chainKey).startsWith('asset:')
  const rootPrefix = String(card.chainKey).split(':')[0]
  const needsCloudinary = rootPrefix === 'body' || (rootPrefix === 'inline' && card.inUse)
  const applyBlocked = needsCloudinary && !cloudinaryReady

  React.useEffect(() => {
    const previous = document.activeElement
    rootRef.current?.focus({ preventScroll: true })
    return () => {
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
        previous.focus({ preventScroll: true })
      }
    }
  }, [])

  const loadAssetImage = React.useCallback(async (displayBaseId, initialLayers = []) => {
    setLoading(true)
    const img = new Image()
    img.decoding = 'async'
    img.src = apiUrl(`wechat-studio/library/file?id=${displayBaseId}`)
    await img.decode()
    setImage(img)
    dispatch({
      type: '__init',
      state: createCanvasState({ width: img.naturalWidth, height: img.naturalHeight, layers: initialLayers }),
    })
    setLoading(false)
  }, [])

  React.useEffect(() => {
    let alive = true
    const open = async () => {
      let id = assetId
      let baseId = baseAssetId
      let layers = initialAsset?.annotations ?? []
      if (!id) {
        const res = await postJson('library/import', { ref: card.lead.ref })
        if (!alive) return
        setState({ library: res.library })
        id = res.assetId
        baseId = res.assetId
        layers = []
        setAssetId(id)
        setBaseAssetId(baseId)
      }
      if (!alive) return
      await loadAssetImage(baseId || id, layers)
    }
    open().catch(err => {
      if (!alive) return
      toast(err.message, true)
      onClose()
    })
    return () => { alive = false }
  }, [])

  // 监听 AI 编辑任务完成 -> 自动打开对比视图（固定使用提交时的源版本作为修改前）
  React.useEffect(() => {
    if (!activeJob || activeJob.status === 'running') return
    if (activeJob.status === 'succeeded' && activeJob.assetIds?.[0]) {
      const nextId = activeJob.assetIds[0]
      const beforeAssetId = activeJobMeta?.sourceAssetId || activeJob.referenceRef?.assetId || assetId
      const beforeIdx = chainItems.findIndex(item => item.kind === 'asset' && item.ref?.assetId === beforeAssetId)
      const afterIdx = chainItems.findIndex(item => item.kind === 'asset' && item.ref?.assetId === nextId)
      const beforeItem = beforeIdx >= 0 ? chainItems[beforeIdx] : null
      setCompare({
        beforeUrl: apiUrl(`wechat-studio/library/file?id=${beforeAssetId}`),
        afterUrl: apiUrl(`wechat-studio/library/file?id=${nextId}`),
        afterAssetId: nextId,
        beforeVer: beforeIdx >= 0 ? `v${beforeIdx + 1}` : '原图',
        beforeLabel: beforeItem?.origin ? (ORIGIN_LABELS[beforeItem.origin] || beforeItem.origin) : '原图',
        afterVer: afterIdx >= 0 ? `v${afterIdx + 1}` : `v${chainItems.length + 1}`,
        afterLabel: ORIGIN_LABELS[activeJob.kind] || '新版本',
        position: 50,
      })
      setStrokes([])
      setRestoredMask(null)
      setInstruction('')
      setActiveJobMeta(null)
      toast(activeJob.kind === 'inpaint' ? '局部重绘完成' : '整图改写完成')
    } else if (activeJob.status === 'failed') {
      toast(activeJob.errors?.[0] || 'AI 编辑失败，请重试。', true)
      setActiveJobMeta(null)
    }
  }, [activeJob, activeJobMeta, assetId, chainItems])

  React.useEffect(() => {
    if (!restoredMask) {
      setRestoredMaskImg(null)
      return
    }
    let alive = true
    const img = new Image()
    img.decoding = 'async'
    img.src = restoredMask
    img.decode().then(() => { if (alive) setRestoredMaskImg(img) }).catch(() => { if (alive) setRestoredMaskImg(null) })
    return () => { alive = false }
  }, [restoredMask])

  React.useEffect(() => {
    const canvas = overlayRef.current
    if (!canvas || !state) return
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const editingId = textDraft?.editId ?? null
    const visibleLayers = editingId ? state.layers.filter(layer => layer.id !== editingId) : state.layers
    drawLayers(ctx, visibleLayers)
    const selected = visibleLayers.find(layer => layer.id === state.selectedId)
    if (selected) drawSelection(ctx, selected)
  }, [state, textDraft?.editId])

  React.useEffect(() => {
    const canvas = maskCanvasRef.current
    if (!canvas || !state) return
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (restoredMaskImg) {
      const tint = document.createElement('canvas')
      tint.width = canvas.width
      tint.height = canvas.height
      const tctx = tint.getContext('2d')
      tctx.drawImage(restoredMaskImg, 0, 0, canvas.width, canvas.height)
      tctx.globalCompositeOperation = 'source-in'
      tctx.fillStyle = 'rgba(201, 100, 62, 0.42)'
      tctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(tint, 0, 0)
    }
    if (strokes.length) paintStrokes(ctx, strokes, 'rgba(201, 100, 62, 0.42)')
  }, [strokes, restoredMaskImg, state, tab])

  React.useEffect(() => {
    if (!textDraft) return
    const id = requestAnimationFrame(() => {
      const input = textInputRef.current
      if (!input) return
      input.focus({ preventScroll: true })
      if (textDraft.editId) input.select()
    })
    return () => cancelAnimationFrame(id)
  }, [textDraft?.key])

  React.useEffect(() => {
    const onKeyDown = event => {
      if (confirmOpen || event.isComposing || event.keyCode === 229) return
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (event.key === 'Tab') {
        const box = rootRef.current
        if (!box) return
        const focusables = [...box.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled):not([hidden]), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')]
          .filter(el => el.offsetParent !== null)
        if (!focusables.length) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (!box.contains(document.activeElement) || document.activeElement === box) {
          event.preventDefault()
          ;(event.shiftKey ? last : first).focus()
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
        return
      }
      if (event.target.closest?.('input, textarea')) return
      const mod = event.metaKey || event.ctrlKey
      if (compare && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault()
        setCompare(prev => prev && {
          ...prev,
          position: Math.max(0, Math.min(100, prev.position + (event.key === 'ArrowLeft' ? -2 : 2))),
        })
        return
      }
      if (tab === 'inpaint' && !compare && !mod) {
        if (event.key === '[') { event.preventDefault(); setBrushScale(s => Math.max(0.3, Number((s - 0.2).toFixed(2)))); return }
        if (event.key === ']') { event.preventDefault(); setBrushScale(s => Math.min(3, Number((s + 0.2).toFixed(2)))); return }
      }
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (tab === 'inpaint' && !event.shiftKey) setStrokes(prev => prev.slice(0, -1))
        else dispatch({ type: event.shiftKey ? 'redo' : 'undo' })
        return
      }
      if ((event.key === 'Backspace' || event.key === 'Delete') && tab === 'annotate' && state?.selectedId) {
        event.preventDefault()
        dispatch({ type: 'remove', id: state.selectedId })
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        if (applyPop) setApplyPop(null)
        else if (textDraft) setTextDraft(null)
        else if (compare) setCompare(null)
        else if (state?.selectedId) dispatch({ type: 'select', id: null })
        else onClose()
        return
      }
      if (tab === 'annotate' && !compare && !mod) {
        const hit = TOOLS.find(item => item.key === event.key.toUpperCase())
        if (hit) setTool(hit.id)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [state?.selectedId, tab, textDraft, compare, applyPop, confirmOpen, onClose])

  React.useEffect(() => {
    if (!applyPop) return
    const onPointerDown = event => {
      if (popRef.current?.contains(event.target) || event.target.closest?.('[data-apply-trigger]')) return
      setApplyPop(null)
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [applyPop])

  const toImage = (event, target) => {
    const rect = target.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * state.width,
      y: ((event.clientY - rect.top) / rect.height) * state.height,
    }
  }

  const openTextEditor = layer => {
    if (!layer || layer.type !== 'text') return
    if (layer.hidden) dispatch({ type: 'update', id: layer.id, patch: { hidden: false } })
    dispatch({ type: 'select', id: layer.id })
    setTextDraft({ key: Date.now(), editId: layer.id, x: layer.x, y: layer.y, text: layer.text ?? '' })
  }

  const commitTextDraft = () => {
    if (!textDraft) return
    const text = textDraft.text.trim()
    if (textDraft.editId) {
      if (!text) dispatch({ type: 'remove', id: textDraft.editId })
      else {
        const prev = state?.layers.find(layer => layer.id === textDraft.editId)
        if (prev && prev.text !== text) dispatch({ type: 'update', id: textDraft.editId, patch: { text } })
      }
    } else if (text) {
      dispatch({ type: 'add', layer: { type: 'text', x: textDraft.x, y: textDraft.y, text } })
    }
    setTextDraft(null)
  }

  const onCanvasDoubleClick = event => {
    if (!state || tab !== 'annotate' || compare) return
    const p = toImage(event, overlayRef.current)
    const hit = hitTest(state.layers, p.x, p.y)
    if (hit?.type === 'text') {
      event.preventDefault()
      openTextEditor(hit)
    }
  }

  // 标注画布指针交互
  const onPointerDown = event => {
    if (!state || tab !== 'annotate' || compare) return
    if (textDraft) commitTextDraft()
    const p = toImage(event, overlayRef.current)
    if (tool === 'text') {
      event.preventDefault()
      setTextDraft({ key: Date.now(), x: p.x, y: p.y, text: '' })
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    if (tool === 'select') {
      const hit = hitTest(state.layers, p.x, p.y)
      dispatch({ type: 'select', id: hit?.id ?? null })
      if (hit) drag.current = { mode: 'move', id: hit.id, from: p, origin: hit }
      return
    }
    if (tool === 'label') {
      dispatch({ type: 'add', layer: { type: 'label', x: p.x, y: p.y } })
      return
    }
    const layer = tool === 'rect'
      ? { type: 'rect', x: p.x, y: p.y, w: 1, h: 1 }
      : { type: 'arrow', x1: p.x, y1: p.y, x2: p.x + 1, y2: p.y + 1 }
    dispatch({ type: 'add', layer })
    drag.current = { mode: 'draw', from: p }
  }

  const onPointerMove = event => {
    if (!drag.current || !state) return
    const p = toImage(event, overlayRef.current)
    const id = drag.current.id ?? state.selectedId
    if (drag.current.mode === 'draw') {
      const { from } = drag.current
      const layer = state.layers.find(item => item.id === id)
      if (!layer) return
      const patch = layer.type === 'rect'
        ? { x: Math.min(from.x, p.x), y: Math.min(from.y, p.y), w: Math.abs(p.x - from.x), h: Math.abs(p.y - from.y) }
        : { x2: p.x, y2: p.y }
      dispatch({ type: 'update', id, patch, transient: true })
    } else {
      const dx = p.x - drag.current.from.x
      const dy = p.y - drag.current.from.y
      const o = drag.current.origin
      const patch = o.type === 'arrow'
        ? { x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy }
        : { x: o.x + dx, y: o.y + dy }
      dispatch({ type: 'update', id, patch, transient: true })
    }
  }

  const onPointerUp = () => {
    if (!drag.current) return
    drag.current = null
    dispatch({ type: 'commit' })
  }

  // 局部重绘 mask 指针交互
  const onMaskDown = event => {
    if (!state || tab !== 'inpaint' || compare || activeJob) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const p = toImage(event, maskCanvasRef.current)
    if (maskMode === 'rect') {
      maskDrag.current = { mode: 'rect', from: p }
      setStrokes(prev => [...prev, { rect: { x: p.x, y: p.y, w: 1, h: 1 } }])
    } else {
      const r = brushRadius(state.width, state.height, brushScale)
      maskDrag.current = { mode: 'brush', r }
      setStrokes(prev => [...prev, { points: [[p.x, p.y]], r }])
    }
  }

  const onMaskMove = event => {
    if (!maskDrag.current || !state) return
    const p = toImage(event, maskCanvasRef.current)
    if (maskDrag.current.mode === 'rect') {
      const { from } = maskDrag.current
      const rect = { x: Math.min(from.x, p.x), y: Math.min(from.y, p.y), w: Math.abs(p.x - from.x), h: Math.abs(p.y - from.y) }
      setStrokes(prev => [...prev.slice(0, -1), { rect }])
    } else {
      setStrokes(prev => {
        const last = prev[prev.length - 1]
        if (!last?.points) return prev
        return [...prev.slice(0, -1), { ...last, points: [...last.points, [p.x, p.y]] }]
      })
    }
  }

  const onMaskUp = () => {
    maskDrag.current = null
  }

  // 对比滑杆拖动
  const updateComparePos = clientX => {
    const board = compareBoardRef.current
    if (!board) return
    const rect = board.getBoundingClientRect()
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100))
    setCompare(prev => prev && { ...prev, position: Math.round(pct) })
  }

  const saveAnnotations = async () => {
    if (!state?.layers.length || !image || !assetId) return
    if (state.layers.length > MAX_ANNOTATIONS) {
      toast(`标注最多 ${MAX_ANNOTATIONS} 个，请先删减后再保存。`, true)
      return
    }
    setSaving(true)
    try {
      const cleanBaseId = baseAssetId || assetId
      const blob = await flattenToPng(image, state.layers)
      const parent = JSON.stringify({ kind: 'asset', assetId })
      const res = await uploadLibraryImage(blob, { origin: 'refine', parent })
      if (res?.uploadedAssetId) {
        const saved = await libraryPost('library/annotate', {
          assetId: res.uploadedAssetId,
          baseAssetId: cleanBaseId,
          annotations: state.layers,
        })
        if (saved) {
          setAssetId(res.uploadedAssetId)
          setBaseAssetId(cleanBaseId)
          toast('已存为新版本')
        } else {
          await libraryPost('library/delete', { assetId: res.uploadedAssetId })
        }
      }
    } catch (err) {
      toast(err.message, true)
    } finally {
      setSaving(false)
    }
  }

  const buildInpaintMask = async () => {
    if (restoredMask && !strokes.length) return restoredMask
    if (restoredMask && strokes.length) {
      let img = restoredMaskImg
      if (!img) {
        img = new Image()
        img.decoding = 'async'
        img.src = restoredMask
        await img.decode()
      }
      const canvas = document.createElement('canvas')
      canvas.width = state.width
      canvas.height = state.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, state.width, state.height)
      paintStrokes(ctx, strokes, '#ffffff')
      return canvas.toDataURL('image/png')
    }
    return maskDataUrl(state.width, state.height, strokes)
  }

  const submitEdit = async event => {
    event.preventDefault()
    if (!assetId || !state || !instruction.trim() || submittingEdit || activeJob) return
    if (tab === 'inpaint' && !strokes.length && !restoredMask) return
    setSubmittingEdit(true)
    const submittedAssetId = assetId
    try {
      const payload = {
        ref: { kind: 'asset', assetId: submittedAssetId },
        mode: tab,
        instruction: instruction.trim(),
        ...(tab === 'inpaint' ? { mask: await buildInpaintMask() } : {}),
      }
      const res = await libraryPost('library/edit', payload)
      if (res?.jobId) setActiveJobMeta({ id: res.jobId, sourceAssetId: submittedAssetId })
    } catch (err) {
      toast(err.message, true)
    } finally {
      setSubmittingEdit(false)
    }
  }

  const switchVersion = async item => {
    if (item.kind !== 'asset' || isDeveloping || submittingEdit) return
    const id = item.ref.assetId
    if (id === assetId && !compare) return
    const nextBaseId = item.baseAssetId || id
    setCompare(null)
    setApplyPop(null)
    setStrokes([])
    setRestoredMask(null)
    setAssetId(id)
    setBaseAssetId(nextBaseId)
    setTextDraft(null)
    try {
      await loadAssetImage(nextBaseId, item.annotations ?? [])
    } catch (err) {
      toast(err.message, true)
    }
  }

  const applyVersion = async id => {
    if (applyingId) return
    setApplyingId(id)
    try {
      const done = await libraryPost('library/apply', { assetId: id })
      if (done) {
        setApplyPop(null)
        toast('已应用到文章')
      }
    } finally {
      setApplyingId(null)
    }
  }

  const openApplyPop = id => {
    if (applyBlocked) {
      onClose()
      setState({ dialog: 'settings' })
      return
    }
    if (!id) return
    setApplyPop(prev => (prev?.assetId === id ? null : { assetId: id }))
  }

  const toggleCompare = () => {
    if (compare) {
      setCompare(null)
      setApplyPop(null)
      return
    }
    if (chainItems.length < 2) return
    const currentIdx = chainItems.findIndex(item => item.kind === 'asset' && item.ref?.assetId === assetId)
    const beforeIdx = 0
    const afterIdx = currentIdx > 0 ? currentIdx : chainItems.length - 1
    const beforeItem = chainItems[beforeIdx]
    const afterItem = chainItems[afterIdx]
    if (!beforeItem || !afterItem || beforeIdx === afterIdx) return
    setApplyPop(null)
    setCompare({
      beforeUrl: apiUrl(beforeItem.url),
      afterUrl: apiUrl(afterItem.url),
      afterAssetId: afterItem.kind === 'asset' ? afterItem.ref.assetId : null,
      beforeVer: `v${beforeIdx + 1}`,
      beforeLabel: beforeItem.origin ? (ORIGIN_LABELS[beforeItem.origin] || beforeItem.origin) : '原图',
      afterVer: `v${afterIdx + 1}`,
      afterLabel: afterItem.origin ? (ORIGIN_LABELS[afterItem.origin] || afterItem.origin) : (KIND_LABELS[afterItem.kind] || '新版本'),
      position: 50,
    })
  }

  const continueEditingCompare = async () => {
    if (!compare?.afterAssetId) return
    const nextId = compare.afterAssetId
    const matched = chainItems.find(item => item.kind === 'asset' && item.ref?.assetId === nextId)
    const nextBaseId = matched?.baseAssetId || nextId
    setCompare(null)
    setApplyPop(null)
    setAssetId(nextId)
    setBaseAssetId(nextBaseId)
    await loadAssetImage(nextBaseId, matched?.annotations ?? [])
  }

  const discardCompare = async () => {
    if (!compare?.afterAssetId) return
    const ok = await confirmAction('这一版会从素材库删除，原图不受影响。', {
      title: '丢弃这一版',
      confirmText: '丢弃',
      danger: true,
    })
    if (!ok) return
    const done = await libraryPost('library/delete', { assetId: compare.afterAssetId })
    if (done) {
      setCompare(null)
      setApplyPop(null)
      toast('已丢弃这一版')
    }
  }

  const ar = state ? state.width / state.height : 1.6
  const kindLabel = KIND_LABELS[cardKind(card)] || '图片'
  const isDeveloping = Boolean(activeJob && activeJob.status === 'running')
  const hasMask = Boolean(strokes.length || restoredMask)
  const currentItem = chainItems.find(item => item.kind === 'asset' && item.ref?.assetId === assetId) ?? null
  const topApplyId = compare?.afterAssetId || (currentItem && currentItem.origin !== 'snapshot' ? assetId : null)
  const applyPopData = React.useMemo(() => {
    if (!applyPop?.assetId) return null
    const targetIdx = chainItems.findIndex(item => item.kind === 'asset' && item.ref?.assetId === applyPop.assetId)
    if (targetIdx < 0) return null
    const targetItem = chainItems[targetIdx]
    const liveIdx = liveAssetId ? chainItems.findIndex(item => item.kind === 'asset' && item.ref?.assetId === liveAssetId) : -1
    const liveItem = liveIdx >= 0 ? chainItems[liveIdx] : liveLead
    const heading = rootPrefix === 'cover'
      ? '换掉这篇的头条封面？'
      : rootPrefix === 'inline'
        ? '换掉这篇的正文插图？'
        : '换掉这篇的正文图片？'
    const targetVer = `v${targetIdx + 1}`
    const liveVer = liveIdx >= 0 ? `v${liveIdx + 1}` : '原图'
    const targetLabel = targetItem.origin ? (ORIGIN_LABELS[targetItem.origin] || targetItem.origin) : '新版本'
    return {
      assetId: applyPop.assetId,
      heading,
      articleTitle: card.articleTitle || '这篇文章',
      liveUrl: apiUrl(liveItem.url),
      liveVer,
      targetUrl: apiUrl(targetItem.url),
      targetVer,
      targetLabel,
    }
  }, [applyPop, chainItems, card, rootPrefix])

  return (
    <div ref={rootRef} tabIndex={-1} className="ws-canvas" role="dialog" aria-modal="true" aria-label="画布精修">
      <header className="ws-canvas-top" data-window-drag="">
        <div className="ws-canvas-left">
          <button type="button" className="ws-canvas-back" onClick={onClose}>← 图库</button>
          <div className="ws-canvas-title">
            <b>{kindLabel}</b>
            <span>{card.articleTitle || card.lead.title || '散页素材'}</span>
          </div>
        </div>
        <div className="ws-canvas-tabs" role="tablist" aria-label="精修方式">
          {[['annotate', '标注'], ['inpaint', '局部重绘'], ['rewrite', '整图改写']].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'is-on' : ''}
              onClick={() => { setTab(id); setCompare(null); setApplyPop(null) }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="ws-canvas-right">
          {tab === 'annotate' && !compare ? (
            <>
              <button type="button" className="ws-canvas-ico" title="撤销（⌘Z）" disabled={!state?.past.length} onClick={() => dispatch({ type: 'undo' })}>↶</button>
              <button type="button" className="ws-canvas-ico" title="重做（⇧⌘Z）" disabled={!state?.future.length} onClick={() => dispatch({ type: 'redo' })}>↷</button>
              <span className="ws-canvas-vsep" aria-hidden="true" />
            </>
          ) : null}
          {chainItems.length >= 2 ? (
            <button
              type="button"
              className={`ws-lib-btn is-line${compare ? ' is-on' : ''}`}
              aria-pressed={Boolean(compare)}
              disabled={isDeveloping || submittingEdit}
              onClick={toggleCompare}
            >
              对比
            </button>
          ) : null}
          {tab === 'annotate' && !compare ? (
            <button type="button" className={canApplyChain ? 'ws-lib-btn is-line' : 'ws-lib-btn is-dark'} disabled={!state?.layers.length || saving} onClick={saveAnnotations}>
              {saving ? '保存中…' : '存为新版本'}
            </button>
          ) : null}
          {canApplyChain ? (
            applyBlocked ? (
              <button type="button" className="ws-lib-btn is-line" onClick={() => { onClose(); setState({ dialog: 'settings' }) }}>需先配图床</button>
            ) : (
              <button
                type="button"
                data-apply-trigger=""
                className="ws-lib-btn is-dark"
                disabled={!topApplyId || Boolean(applyingId) || isDeveloping}
                title={topApplyId ? '应用到文章' : '当前是原图，保存或生成新版本后可应用'}
                onClick={() => openApplyPop(topApplyId)}
              >
                {applyingId ? '应用中…' : '用到文章'}
              </button>
            )
          ) : null}
        </div>
        {applyPopData ? (
          <div ref={popRef} className="ws-canvas-pop" role="dialog" aria-label="确认用到文章">
            <h4>{applyPopData.heading}</h4>
            <p>《{applyPopData.articleTitle}》会改用 {applyPopData.targetVer}。{applyPopData.liveVer} 留在版本链里，想换回来点一下就行。</p>
            <div className="ws-canvas-pop-swap">
              <figure>
                <img src={applyPopData.liveUrl} alt={applyPopData.liveVer} />
                <figcaption>{applyPopData.liveVer} · 现在</figcaption>
              </figure>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              <figure>
                <img src={applyPopData.targetUrl} alt={applyPopData.targetVer} />
                <figcaption>{applyPopData.targetVer} · {applyPopData.targetLabel}</figcaption>
              </figure>
            </div>
            <div className="ws-canvas-pop-actions">
              <button type="button" className="ws-lib-btn is-line" onClick={() => setApplyPop(null)}>再想想</button>
              <button type="button" className="ws-lib-btn is-dark" disabled={Boolean(applyingId)} onClick={() => applyVersion(applyPopData.assetId)}>
                {applyingId === applyPopData.assetId ? '应用中…' : '换上'}
              </button>
            </div>
          </div>
        ) : null}
      </header>

      <aside className="ws-canvas-tools" aria-label="画布工具">
        {tab === 'annotate' ? (
          <>
            {TOOLS.map(item => (
              <button
                key={item.id}
                type="button"
                className={`ws-canvas-tool${tool === item.id ? ' is-on' : ''}`}
                aria-pressed={tool === item.id}
                title={`${item.label}（${item.key}）`}
                onClick={() => setTool(item.id)}
              >
                <span>{item.label}</span>
                <kbd>{item.key}</kbd>
              </button>
            ))}
            <div className="ws-canvas-tsep" aria-hidden="true" />
            {ANNOTATION_COLORS.map(color => (
              <button
                key={color}
                type="button"
                className={`ws-canvas-swatch${state?.color === color ? ' is-on' : ''}`}
                style={{ '--swatch': color }}
                aria-label={`标注颜色 ${color}`}
                aria-pressed={state?.color === color}
                onClick={() => dispatch({ type: 'color', color })}
              />
            ))}
          </>
        ) : tab === 'inpaint' ? (
          <>
            <button type="button" className={`ws-canvas-tool${maskMode === 'brush' ? ' is-on' : ''}`} aria-pressed={maskMode === 'brush'} onClick={() => setMaskMode('brush')}>
              <span>画笔</span>
            </button>
            <button type="button" className={`ws-canvas-tool${maskMode === 'rect' ? ' is-on' : ''}`} aria-pressed={maskMode === 'rect'} onClick={() => setMaskMode('rect')}>
              <span>矩形</span>
            </button>
            <div className="ws-canvas-tsep" aria-hidden="true" />
            <label className="ws-canvas-brush-wrap" title="画笔大小（[ / ] 调节）">
              <span className="ws-canvas-toolnote">笔刷</span>
              <input
                type="range"
                min="0.3"
                max="3"
                step="0.1"
                value={brushScale}
                onChange={event => setBrushScale(Number(event.target.value))}
                className="ws-canvas-brush-range"
              />
            </label>
            <button type="button" className="ws-canvas-tool" disabled={!hasMask} onClick={() => { setStrokes([]); setRestoredMask(null) }}>
              <span>清空</span>
            </button>
          </>
        ) : (
          <p className="ws-canvas-toolnote">在右侧写改法</p>
        )}
      </aside>

      <main className="ws-canvas-stage">
        {loading || !state ? (
          <span className="ws-shimmer">正在载入暗房画布…</span>
        ) : compare ? (
          <div className="ws-canvas-stage-inner" style={{ '--ar': ar }}>
            <div
              ref={compareBoardRef}
              className="ws-canvas-board ws-canvas-compare"
              onPointerDown={event => {
                event.currentTarget.setPointerCapture(event.pointerId)
                compareDrag.current = true
                updateComparePos(event.clientX)
              }}
              onPointerMove={event => { if (compareDrag.current) updateComparePos(event.clientX) }}
              onPointerUp={() => { compareDrag.current = false }}
              onPointerCancel={() => { compareDrag.current = false }}
            >
              <img src={compare.beforeUrl} alt="修改前" draggable={false} />
              <img
                src={compare.afterUrl}
                alt="修改后"
                draggable={false}
                className="ws-canvas-compare-after"
                style={{ clipPath: `inset(0 0 0 ${compare.position}%)` }}
              />
              <div
                className="ws-canvas-divider"
                style={{ left: `${compare.position}%` }}
                role="slider"
                tabIndex={0}
                aria-label="拖动对比修改前后"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={compare.position}
              >
                <span aria-hidden="true">↔</span>
              </div>
              <span className="ws-canvas-compare-tag is-left">
                <em>{compare.beforeVer || '原图'}</em>{compare.beforeLabel ? ` ${compare.beforeLabel}` : ''}
              </span>
              <span className="ws-canvas-compare-tag is-right">
                <em>{compare.afterVer || '新版本'}</em>{compare.afterLabel ? ` ${compare.afterLabel}` : ''}
              </span>
            </div>
            <div className="ws-canvas-cap">
              <span>拖动中线看前后差别 · 键盘 ← → 也行</span>
              <span>{compare.beforeVer || 'v1'} ⟷ {compare.afterVer || 'v2'}</span>
            </div>
            <div className="ws-canvas-compare-bar">
              {canApplyChain && compare.afterAssetId ? (
                applyBlocked ? (
                  <button type="button" className="ws-lib-btn is-line" onClick={() => { onClose(); setState({ dialog: 'settings' }) }}>需先配图床</button>
                ) : (
                  <button type="button" data-apply-trigger="" className="ws-lib-btn is-dark" disabled={Boolean(applyingId)} onClick={() => openApplyPop(compare.afterAssetId)}>
                    {applyingId === compare.afterAssetId ? '应用中…' : '用到文章'}
                  </button>
                )
              ) : null}
              {compare.afterAssetId ? (
                <>
                  <button type="button" className="ws-lib-btn is-line" onClick={continueEditingCompare}>继续改这一版</button>
                  <button type="button" className="ws-lib-btn is-line" onClick={discardCompare}>丢弃这一版</button>
                </>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="ws-canvas-stage-inner" style={{ '--ar': ar }}>
            <div className="ws-canvas-board">
              <img src={image?.src} alt="" draggable={false} />
              <canvas
                ref={overlayRef}
                width={state.width}
                height={state.height}
                className="ws-canvas-overlay"
                style={{ pointerEvents: tab === 'annotate' ? 'auto' : 'none' }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onDoubleClick={onCanvasDoubleClick}
              />
              {tab === 'inpaint' ? (
                <canvas
                  ref={maskCanvasRef}
                  width={state.width}
                  height={state.height}
                  className="ws-canvas-overlay is-mask"
                  onPointerDown={onMaskDown}
                  onPointerMove={onMaskMove}
                  onPointerUp={onMaskUp}
                  onPointerCancel={onMaskUp}
                />
              ) : null}
              {textDraft ? (
                <input
                  key={textDraft.key}
                  ref={textInputRef}
                  type="text"
                  className="ws-canvas-text-input"
                  style={{
                    left: `${Math.min(78, Math.max(2, (textDraft.x / state.width) * 100))}%`,
                    top: `${Math.min(90, Math.max(4, (textDraft.y / state.height) * 100))}%`,
                  }}
                  value={textDraft.text}
                  placeholder="输入标注文字，回车确认"
                  onPointerDown={event => event.stopPropagation()}
                  onChange={event => setTextDraft(prev => prev && { ...prev, text: event.target.value })}
                  onBlur={commitTextDraft}
                  onKeyDown={event => {
                    if (event.isComposing || event.keyCode === 229) return
                    if (event.key === 'Enter') { event.preventDefault(); commitTextDraft() }
                    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setTextDraft(null) }
                  }}
                />
              ) : null}
              {isDeveloping ? (
                <div className="ws-canvas-developing" role="status">
                  <div className="ws-lib-dev-label">
                    <b>显影中</b>
                    <span>{activeJob.kind === 'inpaint' ? '局部重绘生成中…' : '整图改写生成中…'}</span>
                  </div>
                  <div className="ws-lib-dev-bar" />
                </div>
              ) : null}
            </div>
            <div className="ws-canvas-cap">
              <span>{state.width} × {state.height} px</span>
              <span>
                {tab === 'annotate'
                  ? (state.layers.length ? `已添加 ${state.layers.length} 个标注 · 双击文字改字 · Delete 删除选中` : '拖拽框选、点按编号，存为新版本不改原图')
                  : tab === 'inpaint'
                    ? (hasMask ? `${strokes.length ? `已涂抹 ${strokes.length} 笔` : '已恢复上次涂抹区域'} · [ / ] 调笔刷大小` : '在画面上涂出要改的区域，区域外像素保持原样')
                    : '保持构图与比例，在右侧写整体改法'}
              </span>
            </div>
          </div>
        )}
      </main>

      <aside className="ws-canvas-rail" aria-label="精修面板与版本链">
        {tab === 'inpaint' || tab === 'rewrite' ? (
          <form className="ws-canvas-ai" onSubmit={submitEdit}>
            <div className="ws-canvas-rail-head">
              <h3>{tab === 'inpaint' ? '局部重绘' : '整图改写'}</h3>
              <span>{tab === 'inpaint' ? (hasMask ? '已选区域' : '未涂抹') : '整图'}</span>
            </div>
            <div className="ws-canvas-ai-body">
              <textarea
                rows={4}
                maxLength={1000}
                value={instruction}
                placeholder={tab === 'inpaint' ? '比如：把桌上的钢笔换成一枝红梅' : '比如：整体改成水彩插画风，柔和暖光'}
                onChange={event => setInstruction(event.target.value)}
              />
              {tab === 'rewrite' ? (
                <div className="ws-canvas-presets">
                  {REWRITE_PRESETS.map(preset => (
                    <button key={preset} type="button" className="ws-canvas-preset" onClick={() => setInstruction(preset)}>
                      {preset}
                    </button>
                  ))}
                </div>
              ) : null}
              <button
                type="submit"
                className="ws-lib-btn is-dark ws-canvas-ai-submit"
                disabled={!instruction.trim() || (tab === 'inpaint' && !hasMask) || submittingEdit || isDeveloping}
              >
                {submittingEdit || isDeveloping
                  ? '显影中…'
                  : tab === 'inpaint' ? '开始重绘' : '开始改写'}
              </button>
            </div>
          </form>
        ) : null}

        <div className="ws-canvas-rail-head">
          <h3>版本链</h3>
          <span>{chainItems.length} 版</span>
        </div>
        <ul className="ws-canvas-versions">
          {chainItems.map((item, index) => {
            const isAsset = item.kind === 'asset'
            const isCurrent = isAsset && item.ref.assetId === assetId
            const isLive = isAsset ? (item.ref.assetId === liveAssetId) : Boolean(item.inUse)
            return (
              <li key={item.key} className={`ws-canvas-ver${isCurrent ? ' is-on' : ''}`}>
                <button type="button" className="ws-canvas-ver-pick" disabled={!isAsset || isDeveloping || submittingEdit} onClick={() => switchVersion(item)}>
                  <img src={apiUrl(item.url)} alt="" loading="lazy" />
                  <div className="ws-canvas-ver-meta">
                    <b>v{index + 1} · {item.origin ? (ORIGIN_LABELS[item.origin] || item.origin) : KIND_LABELS[item.kind]}</b>
                    <span>{isLive ? (isCurrent ? '文章在用 · 当前画布' : '文章在用') : isCurrent ? '当前画布' : isAsset ? '点击切换' : '历史记录'}</span>
                  </div>
                </button>
                {canApplyChain && isAsset && item.origin !== 'snapshot' ? (
                  applyBlocked ? (
                    <button
                      type="button"
                      className="ws-lib-ulink ws-canvas-apply"
                      title="替换正文或已插入插图需要先配置 Cloudinary 图床"
                      onClick={() => { onClose(); setState({ dialog: 'settings' }) }}
                    >
                      需先配图床
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-apply-trigger=""
                      className="ws-lib-ulink ws-canvas-apply"
                      disabled={Boolean(applyingId)}
                      onClick={() => openApplyPop(item.ref.assetId)}
                    >
                      {applyingId === item.ref.assetId ? '应用中…' : '用到文章'}
                    </button>
                  )
                ) : null}
              </li>
            )
          })}
        </ul>

        {tab === 'annotate' && state ? (
          <section className="ws-canvas-layers-sec" aria-label="标注图层">
            <div className="ws-canvas-rail-head ws-canvas-layers-head">
              <div className="ws-canvas-layers-title">
                <h3>图层</h3>
                <span>{state.layers.length} 个</span>
              </div>
              {state.layers.length > 0 ? (() => {
                const allHidden = state.layers.every(l => l.hidden)
                return (
                  <button
                    type="button"
                    className="ws-lib-ulink ws-canvas-layers-all"
                    onClick={() => dispatch({ type: 'toggle-all-hidden', hidden: !allHidden })}
                  >
                    {allHidden ? '全部显示' : '全部隐藏'}
                  </button>
                )
              })() : null}
            </div>

            {state.layers.length > 0 ? (() => {
              const typeCount = { rect: 0, arrow: 0, label: 0, text: 0 }
              return (
                <ul className="ws-canvas-layers">
                  {state.layers.map(layer => {
                    typeCount[layer.type] = (typeCount[layer.type] || 0) + 1
                    const label = layer.type === 'rect'
                      ? `框 ${typeCount.rect}`
                      : layer.type === 'arrow'
                        ? (typeCount.arrow > 1 ? `箭头 ${typeCount.arrow}` : '箭头')
                        : layer.type === 'label'
                          ? `编号 ${layer.n}`
                          : (layer.text?.trim() || '文字标注')
                    const isSelected = state.selectedId === layer.id
                    const iconColor = layer.color === '#FFFFFF' ? 'var(--ink2)' : (layer.color || 'var(--dh-terracotta)')
                    return (
                      <li key={layer.id} className={`ws-canvas-layer${isSelected ? ' is-on' : ''}${layer.hidden ? ' is-hidden' : ''}`}>
                        <button
                          type="button"
                          className="ws-canvas-layer-pick"
                          onClick={() => {
                            if (layer.hidden) dispatch({ type: 'update', id: layer.id, patch: { hidden: false } })
                            dispatch({ type: 'select', id: layer.id })
                            setTool('select')
                          }}
                          onDoubleClick={layer.type === 'text' ? () => openTextEditor(layer) : undefined}
                        >
                          <svg className="ws-canvas-layer-ico" viewBox="0 0 24 24" style={{ stroke: iconColor }} aria-hidden="true">
                            {layer.type === 'rect' ? <rect x="4" y="6" width="16" height="12" rx="1" /> : null}
                            {layer.type === 'arrow' ? <path d="M5 19L19 5M10 5h9v9" /> : null}
                            {layer.type === 'label' ? <><circle cx="12" cy="12" r="8" /><path d="M12 8.5v7" /></> : null}
                            {layer.type === 'text' ? <path d="M5 6V4h14v2M12 4v16M9 20h6" /> : null}
                          </svg>
                          <span className="ws-canvas-layer-name" title={label}>{label}</span>
                        </button>
                        <div className="ws-canvas-layer-ops">
                          <button
                            type="button"
                            className={`ws-canvas-layer-eye${layer.hidden ? ' is-off' : ''}`}
                            aria-label={layer.hidden ? `显示${label}` : `隐藏${label}`}
                            aria-pressed={Boolean(layer.hidden)}
                            title={layer.hidden ? '显示图层' : '隐藏图层'}
                            onClick={() => dispatch({ type: 'update', id: layer.id, patch: { hidden: !layer.hidden } })}
                          >
                            {layer.hidden ? (
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10.5 10.5 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3.4 4.3M6.6 6.6C4 8.4 2 12 2 12s4 7 10 7c1.4 0 2.7-.3 3.9-.8" />
                              </svg>
                            ) : (
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>
                            )}
                          </button>
                          <button
                            type="button"
                            className="ws-canvas-layer-del"
                            aria-label={`删除${label}`}
                            title="删除图层"
                            onClick={() => dispatch({ type: 'remove', id: layer.id })}
                          >
                            ×
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )
            })() : (
              <p className="ws-canvas-layers-empty">在左侧选框选、箭头、编号或文字，在图上画出来就会列在这里。</p>
            )}

            <p className="ws-canvas-callnote">
              标注是图层，<b>本地合图、不调模型</b>。图层会跟着版本一起保存，下次打开还能接着改字、挪框。
            </p>
          </section>
        ) : null}
      </aside>
    </div>
  )
}
