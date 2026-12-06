// client/library-generate.jsx
// 图库生图抽屉：支持文生图 / 图生图、四档比例、可选插图画风、1-4 张与生成后预绑定。
import React from 'react'
import { apiUrl } from './runtime.js'
import { libraryPost, uploadLibraryImage, useStudio } from './state.js'

export const ASPECTS = [
  { id: 'cover', label: '封面', hint: '2.35:1' },
  { id: 'inline', label: '插图', hint: '16:9' },
  { id: 'square', label: '方图', hint: '1:1' },
  { id: 'portrait', label: '竖图', hint: '3:4' },
]

export function GenerateDrawer({
  reference = null,
  initialPrompt = '',
  initialAspect = null,
  initialCount = 1,
  styles = [],
  onClose,
}) {
  const library = useStudio(s => s.library)
  const pending = useStudio(s => s.libraryPending)
  const [prompt, setPrompt] = React.useState(initialPrompt)
  const [aspect, setAspect] = React.useState(initialAspect || (reference?.kind === 'cover' ? 'cover' : 'inline'))
  const [styleId, setStyleId] = React.useState('')
  const [count, setCount] = React.useState(initialCount || 1)
  const [ref, setRef] = React.useState(reference)
  const [bind, setBind] = React.useState({ target: 'none' })
  const drawerRef = React.useRef(null)
  const promptRef = React.useRef(null)

  React.useEffect(() => {
    const previous = document.activeElement
    promptRef.current?.focus({ preventScroll: true })
    return () => {
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
        previous.focus({ preventScroll: true })
      }
    }
  }, [])

  React.useEffect(() => {
    const onKeyDown = event => {
      if (event.isComposing || event.keyCode === 229) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
        return
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (event.key === 'Tab') {
        const box = drawerRef.current
        if (!box) return
        const focusables = [...box.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled):not([hidden]), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])')]
          .filter(el => el.offsetParent !== null)
        if (!focusables.length) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (!box.contains(document.activeElement)) {
          event.preventDefault()
          ;(event.shiftKey ? last : first).focus()
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  const pickFile = async file => {
    if (!file) return
    const next = await uploadLibraryImage(file, { origin: 'upload' })
    const uploaded = next?.items
      .filter(item => item.kind === 'asset')
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0]
    if (uploaded) setRef(uploaded)
  }

  const handlePaste = event => {
    const file = [...(event.clipboardData?.files ?? [])].find(f => /^image\/(png|jpeg)$/.test(f.type))
    if (file) {
      event.preventDefault()
      pickFile(file)
    }
  }

  const bindInvalid = (bind.target === 'cover' && !bind.articleId) || (bind.target === 'bag' && !bind.bagId)

  const submit = async event => {
    event.preventDefault()
    if (!prompt.trim() || bindInvalid) return
    const done = await libraryPost('library/generate', {
      prompt,
      aspect,
      count,
      styleId: styleId || null,
      referenceRef: ref?.ref ?? null,
      bindTo: bind.target === 'none' ? null : bind,
    })
    if (done) onClose()
  }

  return (
    <div className="ws-lib-scrim" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
      <aside
        ref={drawerRef}
        className="ws-lib-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ws-lib-drawer-title"
        onPaste={handlePaste}
      >
        <form onSubmit={submit} className="ws-lib-drawer-body">
          <header className="ws-lib-drawer-head">
            <div>
              <h2 id="ws-lib-drawer-title">{ref ? '图生图' : '生图'}</h2>
              <span className="ws-lib-drawer-hint">生成后自动入库，可随时精修或绑定</span>
            </div>
            <button type="button" className="ws-lib-lb-close" aria-label="关闭" onClick={onClose}>×</button>
          </header>

          <div className="ws-lib-drawer-scroll">
            <label className="ws-lib-field">
              <div className="ws-lib-flabel">
                <b>提示词</b>
                <span>描述画面主体、光线与留白</span>
              </div>
              <div className="ws-lib-pwrap">
                <textarea
                  ref={promptRef}
                  rows={5}
                  value={prompt}
                  maxLength={2000}
                  placeholder="比如：宣纸质感的蓝鲸跃出水面，留白多，适合做封面"
                  onChange={event => setPrompt(event.target.value)}
                />
                <small className="ws-lib-count-hint">{prompt.length} / 2000</small>
              </div>
            </label>

            <div className="ws-lib-field">
              <div className="ws-lib-flabel">
                <b>参考图</b>
                <span>可选 · 传图即转为图生图</span>
              </div>
              {ref ? (
                <div className="ws-lib-ref">
                  <img src={apiUrl(ref.url)} alt="" />
                  <div className="ws-lib-ref-info">
                    <strong>{ref.title || ref.articleTitle || '已选参考图'}</strong>
                    <span>新图会挂在它的版本链下</span>
                    <button type="button" className="ws-lib-ulink" onClick={() => setRef(null)}>移除参考图</button>
                  </div>
                </div>
              ) : (
                <label className="ws-lib-drop">
                  <input type="file" accept="image/png,image/jpeg" onChange={event => pickFile(event.target.files?.[0])} />
                  <span>拖入、粘贴或选择一张 PNG / JPEG</span>
                </label>
              )}
            </div>

            <fieldset className="ws-lib-field">
              <legend className="ws-lib-flabel"><b>比例</b><span>生成后自动裁成精确比例</span></legend>
              <div className="ws-lib-aspects">
                {ASPECTS.map(item => (
                  <label key={item.id} className={`ws-lib-aspect is-${item.id}${aspect === item.id ? ' is-on' : ''}`}>
                    <input type="radio" name="aspect" value={item.id} checked={aspect === item.id} onChange={() => setAspect(item.id)} />
                    <i aria-hidden="true" />
                    <span>{item.label}</span>
                    <small>{item.hint}</small>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="ws-lib-field">
              <div className="ws-lib-flabel"><b>画风</b><span>可选 · 沿用插图风格库</span></div>
              <select value={styleId} onChange={event => setStyleId(event.target.value)}>
                <option value="">不套画风，完全按提示词</option>
                {styles.map(style => <option key={style.id} value={style.id}>{style.name}</option>)}
              </select>
            </label>

            <div className="ws-lib-field ws-lib-field-row">
              <div className="ws-lib-flabel"><b>张数</b></div>
              <div className="ws-lib-seg" role="group" aria-label="生成张数">
                {[1, 2, 3, 4].map(n => (
                  <button key={n} type="button" className={count === n ? 'is-on' : ''} aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>
                ))}
              </div>
            </div>

            <BindTargetPicker value={bind} onChange={setBind} articles={library?.articles ?? []} bags={library?.bags ?? []} />
          </div>

          <footer className="ws-lib-drawer-foot">
            <button type="button" className="ws-lib-btn is-line" onClick={onClose}>取消</button>
            <button type="submit" className="ws-lib-btn is-dark" disabled={!prompt.trim() || bindInvalid || pending === 'library/generate'}>
              {pending === 'library/generate' ? '提交中…' : `生成 ${count} 张`}
            </button>
          </footer>
        </form>
      </aside>
    </div>
  )
}

export function BindTargetPicker({ value, onChange, articles, bags }) {
  const switchTarget = target => {
    if (target === 'cover') onChange({ target, articleId: articles[0]?.id ?? '' })
    else if (target === 'bag') onChange({ target, bagId: bags[0]?.id ?? '' })
    else onChange({ target: 'none' })
  }
  return (
    <fieldset className="ws-lib-field">
      <legend className="ws-lib-flabel"><b>生成后去向</b><span>也可以先放散页，稍后再绑</span></legend>
      <select value={value.target} onChange={event => switchTarget(event.target.value)}>
        <option value="none">先不绑定，留在散页</option>
        <option value="cover" disabled={!articles.length}>某篇文章的封面候选</option>
        <option value="bag" disabled={!bags.length}>备稿选题袋</option>
      </select>
      {value.target === 'cover' ? (
        <select value={value.articleId ?? ''} onChange={event => onChange({ ...value, articleId: event.target.value })} required>
          <option value="" disabled>选择文章</option>
          {articles.map(article => <option key={article.id} value={article.id}>{article.title}</option>)}
        </select>
      ) : null}
      {value.target === 'bag' ? (
        <select value={value.bagId ?? ''} onChange={event => onChange({ ...value, bagId: event.target.value })} required>
          <option value="" disabled>选择选题袋</option>
          {bags.map(bag => <option key={bag.id} value={bag.id}>{bag.title}</option>)}
        </select>
      ) : null}
    </fieldset>
  )
}
