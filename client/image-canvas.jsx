// client/image-canvas.jsx
// 全屏暗房画布：Phase 3 实现标注（框选 / 箭头 / 编号 / 文字）、版本链、保存新版本与「用到文章」；Phase 4 追加局部重绘与整图改写。
import React from 'react'
import { ANNOTATION_COLORS, canvasReducer, createCanvasState, hitTest } from './canvas-model.js'
import { drawLayers, drawSelection, flattenToPng } from './canvas-render.js'
import { cardKind, KIND_LABELS } from './library-model.js'
import { apiUrl } from './runtime.js'
import { libraryPost, postJson, setState, toast, uploadLibraryImage, useStudio } from './state.js'

const TOOLS = [
  { id: 'select', label: '选择', key: 'V' },
  { id: 'rect', label: '框选', key: 'R' },
  { id: 'arrow', label: '箭头', key: 'A' },
  { id: 'label', label: '编号', key: 'N' },
  { id: 'text', label: '文字', key: 'T' },
]

const ORIGIN_LABELS = {
  snapshot: '原图快照',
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

export function ImageCanvas({ card, onClose }) {
  const library = useStudio(s => s.library)
  const cloudinaryReady = Boolean(useStudio(s => s.data?.cloudinaryReady))
  const confirmOpen = Boolean(useStudio(s => s.confirmDialog))
  const initialAsset = React.useMemo(() => resolveInitialAsset(card), [card])
  const [assetId, setAssetId] = React.useState(initialAsset ? initialAsset.ref.assetId : null)
  const [baseAssetId, setBaseAssetId] = React.useState(initialAsset ? (initialAsset.baseAssetId || initialAsset.ref.assetId) : null)
  const [image, setImage] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [tool, setTool] = React.useState('rect')
  const [state, dispatch] = React.useReducer(canvasReducer, null)
  const [tab, setTab] = React.useState('annotate')
  const [saving, setSaving] = React.useState(false)
  const [applyingId, setApplyingId] = React.useState(null)
  const [textDraft, setTextDraft] = React.useState(null)
  const rootRef = React.useRef(null)
  const overlayRef = React.useRef(null)
  const textInputRef = React.useRef(null)
  const drag = React.useRef(null)

  const chainItems = React.useMemo(() => {
    const items = (library?.items ?? []).filter(item => item.chainKey === card.chainKey)
    return items.length ? items : card.versions
  }, [library, card])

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

  React.useEffect(() => {
    const canvas = overlayRef.current
    if (!canvas || !state) return
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    drawLayers(ctx, state.layers)
    const selected = state.layers.find(layer => layer.id === state.selectedId)
    if (selected) drawSelection(ctx, selected)
  }, [state])

  React.useEffect(() => {
    if (textDraft) textInputRef.current?.focus({ preventScroll: true })
  }, [textDraft])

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
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        dispatch({ type: event.shiftKey ? 'redo' : 'undo' })
        return
      }
      if ((event.key === 'Backspace' || event.key === 'Delete') && state?.selectedId) {
        event.preventDefault()
        dispatch({ type: 'remove', id: state.selectedId })
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        if (textDraft) setTextDraft(null)
        else if (state?.selectedId) dispatch({ type: 'select', id: null })
        else onClose()
        return
      }
      if (tab === 'annotate' && !mod) {
        const hit = TOOLS.find(item => item.key === event.key.toUpperCase())
        if (hit) setTool(hit.id)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [state?.selectedId, tab, textDraft, confirmOpen, onClose])

  const toImage = event => {
    const rect = overlayRef.current.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * state.width,
      y: ((event.clientY - rect.top) / rect.height) * state.height,
    }
  }

  const commitTextDraft = () => {
    if (!textDraft) return
    const text = textDraft.text.trim()
    if (text) dispatch({ type: 'add', layer: { type: 'text', x: textDraft.x, y: textDraft.y, text } })
    setTextDraft(null)
  }

  const onPointerDown = event => {
    if (!state || tab !== 'annotate') return
    if (textDraft) commitTextDraft()
    event.currentTarget.setPointerCapture(event.pointerId)
    const p = toImage(event)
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
    if (tool === 'text') {
      setTextDraft({ x: p.x, y: p.y, text: '' })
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
    const p = toImage(event)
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

  const switchVersion = async item => {
    if (item.kind !== 'asset') return
    const id = item.ref.assetId
    if (id === assetId) return
    const nextBaseId = item.baseAssetId || id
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
      if (done) toast('已应用到文章')
    } finally {
      setApplyingId(null)
    }
  }

  const ar = state ? state.width / state.height : 1.6
  const kindLabel = KIND_LABELS[cardKind(card)] || '图片'

  return (
    <div ref={rootRef} tabIndex={-1} className="ws-canvas" role="dialog" aria-modal="true" aria-label="画布精修">
      <header className="ws-canvas-top">
        <div className="ws-canvas-left">
          <button type="button" className="ws-canvas-back" onClick={onClose}>← 图库</button>
          <div className="ws-canvas-title">
            <b>{kindLabel}</b>
            <span>{card.articleTitle || card.lead.title || '散页素材'}</span>
          </div>
        </div>
        <div className="ws-canvas-tabs" role="tablist" aria-label="精修方式">
          {[['annotate', '标注'], ['inpaint', '局部重绘'], ['rewrite', '整图改写']].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        <div className="ws-canvas-right">
          {tab === 'annotate' ? (
            <>
              <button type="button" className="ws-canvas-ico" title="撤销（⌘Z）" disabled={!state?.past.length} onClick={() => dispatch({ type: 'undo' })}>↶</button>
              <button type="button" className="ws-canvas-ico" title="重做（⇧⌘Z）" disabled={!state?.future.length} onClick={() => dispatch({ type: 'redo' })}>↷</button>
              <span className="ws-canvas-vsep" aria-hidden="true" />
              <button type="button" className="ws-lib-btn is-dark" disabled={!state?.layers.length || saving} onClick={saveAnnotations}>
                {saving ? '保存中…' : '保存为新版本'}
              </button>
            </>
          ) : null}
        </div>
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
        ) : (
          <p className="ws-canvas-toolnote">AI 编辑将在 Phase 4 接入</p>
        )}
      </aside>

      <main className="ws-canvas-stage">
        {loading || !state ? (
          <span className="ws-shimmer">正在载入暗房画布…</span>
        ) : (
          <div className="ws-canvas-stage-inner" style={{ '--ar': ar }}>
            <div className="ws-canvas-board">
              <img src={image?.src} alt="" draggable={false} />
              <canvas
                ref={overlayRef}
                width={state.width}
                height={state.height}
                className="ws-canvas-overlay"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              />
              {textDraft ? (
                <input
                  ref={textInputRef}
                  type="text"
                  className="ws-canvas-text-input"
                  style={{
                    left: `${(textDraft.x / state.width) * 100}%`,
                    top: `${(textDraft.y / state.height) * 100}%`,
                  }}
                  value={textDraft.text}
                  placeholder="输入标注文字，回车确认"
                  onChange={event => setTextDraft(prev => prev && { ...prev, text: event.target.value })}
                  onBlur={commitTextDraft}
                  onKeyDown={event => {
                    if (event.key === 'Enter') { event.preventDefault(); commitTextDraft() }
                    if (event.key === 'Escape') { event.preventDefault(); setTextDraft(null) }
                  }}
                />
              ) : null}
            </div>
            <div className="ws-canvas-cap">
              <span>{state.width} × {state.height} px</span>
              <span>{state.layers.length ? `已添加 ${state.layers.length} 个标注 · Delete 删除选中` : '拖拽框选、点按编号，存为新版本不改原图'}</span>
            </div>
          </div>
        )}
      </main>

      <aside className="ws-canvas-rail" aria-label="版本链">
        <div className="ws-canvas-rail-head">
          <h3>版本链</h3>
          <span>{chainItems.length} 版</span>
        </div>
        <ul className="ws-canvas-versions">
          {chainItems.map((item, index) => {
            const isAsset = item.kind === 'asset'
            const isCurrent = isAsset && item.ref.assetId === assetId
            return (
              <li key={item.key} className={`ws-canvas-ver${isCurrent ? ' is-on' : ''}`}>
                <button type="button" className="ws-canvas-ver-pick" disabled={!isAsset} onClick={() => switchVersion(item)}>
                  <img src={apiUrl(item.url)} alt="" loading="lazy" />
                  <div className="ws-canvas-ver-meta">
                    <b>v{index + 1} · {item.origin ? (ORIGIN_LABELS[item.origin] || item.origin) : KIND_LABELS[item.kind]}</b>
                    <span>{item.inUse ? '文章在用' : isCurrent ? '当前画布' : '点击切换'}</span>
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
                      className="ws-lib-ulink ws-canvas-apply"
                      disabled={Boolean(applyingId)}
                      onClick={() => applyVersion(item.ref.assetId)}
                    >
                      {applyingId === item.ref.assetId ? '应用中…' : '用到文章'}
                    </button>
                  )
                ) : null}
              </li>
            )
          })}
        </ul>
      </aside>
    </div>
  )
}
