// client/library.jsx
import React from 'react'
import { buildLibrarySections, cardKind, KIND_LABELS, LIBRARY_FILTERS } from './library-model.js'
import { openArticleInPaper } from './prep-shared.jsx'
import { apiUrl } from './runtime.js'
import { copyText, loadLibrary, setState, useStudio } from './state.js'

function usePoll(active, fn, ms) {
  React.useEffect(() => {
    if (!active) return undefined
    const timer = setInterval(fn, ms)
    return () => clearInterval(timer)
  }, [active, ms])
}

export function LibraryView() {
  const library = useStudio(s => s.library)
  const error = useStudio(s => s.libraryError)
  const [kind, setKind] = React.useState('all')
  const [query, setQuery] = React.useState('')
  const [layout, setLayout] = React.useState('article')
  const [historyOpen, setHistoryOpen] = React.useState(() => new Set())
  const [freeOpen, setFreeOpen] = React.useState(true)
  React.useEffect(() => { loadLibrary() }, [])
  usePoll(Boolean(library?.jobs?.some(job => job.status === 'running')), () => loadLibrary({ quiet: true }), 1500)
  const sections = React.useMemo(
    () => buildLibrarySections(library?.items ?? [], { kind, query, layout, historyOpen }),
    [library, kind, query, layout, historyOpen],
  )
  const toggleHistory = id => setHistoryOpen(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  if (!library) {
    return <div className="ws-center">{error ? <p className="ws-muted">图库加载失败：{error}</p> : <span className="ws-shimmer">正在整理图库…</span>}</div>
  }
  const total = library.items.length
  return (
    <section className="ws-lib" aria-label="图库">
      <header className="ws-lib-head">
        <div className="ws-lib-title">
          <h1>图库</h1>
          <p className="ws-lib-sub">{total ? `${library.articles.length} 篇稿件 · ${total} 张图` : '还没有图'}</p>
        </div>
        <div className="ws-lib-tools">
          <div className="ws-lib-seg" role="tablist" aria-label="图片类型">
            {LIBRARY_FILTERS.map(filter => (
              <button key={filter.id} type="button" role="tab" aria-selected={kind === filter.id} className={kind === filter.id ? 'is-on' : ''} onClick={() => setKind(filter.id)}>
                {filter.label}{filter.id !== 'all' && library.counts[filter.id] ? <small>{library.counts[filter.id]}</small> : null}
              </button>
            ))}
          </div>
          <label className="ws-lib-search">
            <span className="ws-sr">搜索图库</span>
            <input type="search" value={query} placeholder="搜文章标题或提示词" onChange={event => setQuery(event.target.value)} />
          </label>
          <div className="ws-lib-seg is-quiet" role="tablist" aria-label="排列方式">
            <button type="button" role="tab" aria-selected={layout === 'article'} className={layout === 'article' ? 'is-on' : ''} onClick={() => setLayout('article')}>按文章</button>
            <button type="button" role="tab" aria-selected={layout === 'flat'} className={layout === 'flat' ? 'is-on' : ''} onClick={() => setLayout('flat')}>平铺</button>
          </div>
        </div>
      </header>
      {library.failedArticles ? <p className="ws-lib-problem">{library.failedArticles} 篇稿件读取失败，它们的图没有列出来。</p> : null}
      {!sections.length ? (
        <div className="ws-lib-empty">
          <p>{total ? '没有符合条件的图。' : '这里会收齐你的封面、插图和正文图片。'}</p>
        </div>
      ) : sections.map(section => (
        <LibrarySection
          key={section.id}
          section={section}
          collapsed={section.id === 'assets' && !freeOpen}
          onToggleCollapsed={section.id === 'assets' ? () => setFreeOpen(open => !open) : null}
          historyOpen={historyOpen.has(section.id)}
          onToggleHistory={() => toggleHistory(section.id)}
        />
      ))}
    </section>
  )
}

function LibrarySection({ section, collapsed, onToggleCollapsed, historyOpen, onToggleHistory }) {
  const isArticle = section.id !== 'assets' && section.id !== 'flat'
  return (
    <section className="ws-lib-section" aria-label={section.title || '全部图片'}>
      {section.title ? (
        <header className="ws-lib-section-head">
          {isArticle
            ? <button type="button" className="ws-lib-article" onClick={() => openArticleInPaper(section.id)}>{section.title}</button>
            : <button type="button" className="ws-lib-article" aria-expanded={!collapsed} onClick={onToggleCollapsed}>{section.title}</button>}
          <span className="ws-lib-count">{section.cards.length}</span>
          {isArticle && (section.hiddenCovers || historyOpen) ? (
            <button type="button" className="ws-lib-history" aria-pressed={historyOpen} onClick={onToggleHistory}>
              {historyOpen ? '收起历史候选' : `含 ${section.hiddenCovers} 张历史候选`}
            </button>
          ) : null}
        </header>
      ) : null}
      {collapsed ? null : (
        <ul className="ws-lib-grid">
          {section.cards.map(card => <LibraryCard key={card.chainKey} card={card} />)}
        </ul>
      )}
    </section>
  )
}

function LibraryCard({ card }) {
  const [broken, setBroken] = React.useState(Boolean(card.lead.broken))
  const kind = cardKind(card)
  const lead = card.lead
  const isRemoteBody = kind === 'body' && /^https?:/.test(lead.url)
  const jump = async () => {
    if (!card.articleId) return
    const opened = await openArticleInPaper(card.articleId)
    if (opened && lead.anchorBlockId) setState({ paperJump: { articleId: card.articleId, blockId: lead.anchorBlockId } })
  }
  return (
    <li className={`ws-lib-card is-${kind}${broken ? ' is-broken' : ''}`}>
      <figure className="ws-lib-thumb">
        {broken
          ? <div className="ws-lib-broken" role="img" aria-label="图片链接失效">链接失效</div>
          : <img src={apiUrl(lead.url)} alt={lead.title || lead.anchorText || KIND_LABELS[kind]} loading="lazy" decoding="async" onError={() => setBroken(true)} />}
        <figcaption className="ws-lib-tags">
          <span className="ws-lib-kind">{KIND_LABELS[kind]}</span>
          {card.inUse ? <span className="ws-lib-inuse" title="文章正在使用">在用</span> : null}
          {card.versionLabel ? <span className="ws-lib-version">{card.versionLabel}</span> : null}
        </figcaption>
      </figure>
      <div className="ws-lib-meta">
        {card.articleId
          ? <button type="button" className="ws-lib-link" onClick={jump}>{card.articleTitle}</button>
          : <span className="ws-lib-free">{lead.prompt ? lead.prompt.slice(0, 24) : '未绑定'}</span>}
        {lead.anchorText ? <span className="ws-lib-anchor">「{lead.anchorText}」</span> : null}
      </div>
      <div className="ws-lib-actions">
        {!isRemoteBody ? (
          <a className="ws-lib-act" href={apiUrl(`${lead.url}${lead.url.includes('?') ? '&' : '?'}download=1`)} download>下载</a>
        ) : null}
        {lead.prompt ? <button type="button" className="ws-lib-act" onClick={() => copyText(lead.prompt, '已复制提示词')}>复制提示词</button> : null}
      </div>
    </li>
  )
}
