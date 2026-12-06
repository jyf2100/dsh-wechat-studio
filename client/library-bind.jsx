// client/library-bind.jsx
// 图库绑定对话框：把素材复制到文章封面候选、正文插图候选或备稿选题袋。
import React from 'react'
import { apiUrl } from './runtime.js'
import { libraryPost, requestLibraryBlocks, useStudio } from './state.js'

export function BindDialog({ card, onClose }) {
  const library = useStudio(s => s.library)
  const pending = useStudio(s => s.libraryPending)
  const [target, setTarget] = React.useState('cover')
  const [articleId, setArticleId] = React.useState(library?.articles?.[0]?.id ?? '')
  const [blocks, setBlocks] = React.useState([])
  const [loadingBlocks, setLoadingBlocks] = React.useState(false)
  const [blockId, setBlockId] = React.useState('')
  const [bagId, setBagId] = React.useState(library?.bags?.[0]?.id ?? '')
  const [select, setSelect] = React.useState(true)
  const dialogRef = React.useRef(null)

  React.useEffect(() => {
    const previous = document.activeElement
    dialogRef.current?.focus({ preventScroll: true })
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
        const box = dialogRef.current
        if (!box) return
        const focusables = [...box.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled):not([hidden]), select:not(:disabled), [tabindex]:not([tabindex="-1"])')]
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
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  React.useEffect(() => {
    if (target !== 'inline' || !articleId) return
    let alive = true
    setLoadingBlocks(true)
    requestLibraryBlocks(articleId).then(list => {
      if (alive) {
        setBlocks(list)
        setBlockId('')
        setLoadingBlocks(false)
      }
    })
    return () => { alive = false }
  }, [target, articleId])

  const assetId = card.lead.ref.assetId
  const ratio = card.lead.width && card.lead.height ? card.lead.width / card.lead.height : 0
  const needsCrop = target === 'cover' && ratio > 0 && Math.abs(ratio - 47 / 20) > 0.02
  const eligibleBlocks = blocks.filter(block => ['para', 'list', 'quote', 'heading'].includes(block.kind))
  const disabled = pending === 'library/bind'
    || (target === 'inline' && !blockId)
    || (target === 'bag' ? !bagId : !articleId)

  const submit = async event => {
    event.preventDefault()
    if (disabled) return
    const body = target === 'bag'
      ? { assetId, target, bagId }
      : { assetId, target, articleId, ...(target === 'inline' ? { blockId } : { select }) }
    if (await libraryPost('library/bind', body)) onClose()
  }

  return (
    <div className="ws-lib-scrim" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
      <form
        ref={dialogRef}
        tabIndex={-1}
        className="ws-lib-bind"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ws-lib-bind-title"
        onSubmit={submit}
      >
        <div className="ws-lib-bprev">
          <span className="ws-lib-bprev-k">印样预览</span>
          <div className={`ws-lib-cropper${target === 'cover' ? ' is-cover' : ''}`}>
            <img src={apiUrl(card.lead.url)} alt="" />
            {target === 'cover' ? <div className="ws-lib-crop-win" aria-hidden="true" /> : null}
          </div>
          <p className="ws-lib-bprev-note">
            {target === 'cover'
              ? needsCrop
                ? '原图不是 2.35:1，绑定时会按中心 47:20 区域裁切一份副本写入文章，散页原图保持不动。'
                : '原图符合 2.35:1 封面比例，绑定时会复制一份写入文章封面候选。'
              : target === 'inline'
                ? '会复制一份进入文章的插图候选列表，不会直接改写正文；去稿面确认位置后点「插入」即可。'
                : '会复制到备稿箱并在所选选题袋中新建一条带图纸条，原图仍保留在散页。'}
          </p>
        </div>

        <div className="ws-lib-bform">
          <header className="ws-lib-drawer-head">
            <h2 id="ws-lib-bind-title">绑定到</h2>
            <button type="button" className="ws-lib-lb-close" aria-label="关闭" onClick={onClose}>×</button>
          </header>

          <div className="ws-lib-modes" role="tablist" aria-label="绑定目标">
            {[['cover', '封面候选'], ['inline', '正文插图'], ['bag', '选题袋']].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={target === id} className={target === id ? 'is-on' : ''} onClick={() => setTarget(id)}>{label}</button>
            ))}
          </div>

          <div className="ws-lib-bbody">
            {target !== 'bag' ? (
              <label className="ws-lib-field">
                <div className="ws-lib-flabel"><b>选择文章</b></div>
                {(library?.articles ?? []).length ? (
                  <select value={articleId} onChange={event => setArticleId(event.target.value)}>
                    {(library?.articles ?? []).map(article => (
                      <option key={article.id} value={article.id}>{article.title}</option>
                    ))}
                  </select>
                ) : (
                  <p className="ws-note">还没有可绑定的未归档文章。</p>
                )}
              </label>
            ) : (
              <label className="ws-lib-field">
                <div className="ws-lib-flabel"><b>选择选题袋</b></div>
                {(library?.bags ?? []).length ? (
                  <select value={bagId} onChange={event => setBagId(event.target.value)}>
                    {(library?.bags ?? []).map(bag => (
                      <option key={bag.id} value={bag.id}>{bag.title}</option>
                    ))}
                  </select>
                ) : (
                  <p className="ws-note">备稿箱里还没有未归档的选题袋。</p>
                )}
              </label>
            )}

            {target === 'cover' ? (
              <label className="ws-lib-check" style={{ marginTop: 16 }}>
                <input type="checkbox" checked={select} onChange={event => setSelect(event.target.checked)} />
                <span>同时设为这篇文章的当前封面</span>
              </label>
            ) : null}

            {target === 'inline' ? (
              <div className="ws-lib-field">
                <div className="ws-lib-flabel"><b>锚点段落</b><span>插图会挂在所选段落下方</span></div>
                {loadingBlocks ? (
                  <p className="ws-note">正在读取段落…</p>
                ) : eligibleBlocks.length ? (
                  <ol className="ws-lib-blocks" aria-label="选择插入位置">
                    {eligibleBlocks.map((block, index) => (
                      <li key={block.id}>
                        <label className={block.taken ? 'is-taken' : ''}>
                          <input
                            type="radio"
                            name="block"
                            value={block.id}
                            disabled={block.taken}
                            checked={blockId === block.id}
                            onChange={() => setBlockId(block.id)}
                          />
                          <span className="ws-lib-block-num">{String(index + 1).padStart(2, '0')}</span>
                          <span className="ws-lib-block-text">{block.excerpt || '（空段落）'}</span>
                          {block.taken ? <small>已有插图</small> : null}
                        </label>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="ws-note">这篇文章还没有可挂插图的正文段落。</p>
                )}
              </div>
            ) : null}
          </div>

          <footer className="ws-lib-drawer-foot">
            <button type="button" className="ws-lib-btn is-line" onClick={onClose}>取消</button>
            <button type="submit" className="ws-lib-btn is-dark" disabled={disabled}>
              {pending === 'library/bind' ? '绑定中…' : '确认绑定'}
            </button>
          </footer>
        </div>
      </form>
    </div>
  )
}
