import React from 'react'
import { AGY_API_PRESETS, describeAgyState, formatAgyLabel, groupAgyModels, hostOf, matchPreset } from './agy-model-dialog-model.js'
import { DialogIcon, RadioMark } from './model-dialog.jsx'
import { formatProviderDisplay } from './model-dialog-model.js'
import { useDialogClose, useSlidingIndicator } from './motion.jsx'
import { getHostBridge } from './runtime.js'
import { refresh, setState } from './state.js'

const FOLLOW_KEY = '__follow__'
const ROUTE_ICON = { chat: 'chat', cli: 'terminal', copy: 'copy' }

function ElementTile({ seal, isOn }) {
  return (
    <span className={`ws-am-tile${seal.isElement ? ' is-element' : ''}${isOn ? ' is-on' : ''}`} aria-hidden="true">
      {seal.number ? <i>{seal.number}</i> : null}
      {seal.symbol}
    </span>
  )
}

function ModelCell({ cell, savingKey, busy, onPick }) {
  if (!cell) return <span className="ws-am-cell is-void" aria-hidden="true">·</span>
  const saving = savingKey === cell.id
  return (
    <button
      type="button"
      role="radio"
      aria-checked={cell.isSelected}
      title={cell.label}
      disabled={busy && !saving}
      className={`ws-am-cell${cell.isSelected ? ' is-on' : ''}${saving ? ' is-saving' : ''}`}
      onClick={() => onPick(cell)}
    >
      {saving ? <span className="ws-md-spinner" aria-label="正在保存" /> : cell.text}
    </button>
  )
}

export function AgyModelDialog() {
  const hostBridge = getHostBridge()
  const [cfg, setCfg] = React.useState(null)
  const [loadError, setLoadError] = React.useState('')
  const [tab, setTab] = React.useState('subscription')
  const [models, setModels] = React.useState(null)
  const [modelsError, setModelsError] = React.useState('')
  const [modelsLoading, setModelsLoading] = React.useState(false)
  const [form, setForm] = React.useState({ baseUrl: AGY_API_PRESETS[1].baseUrl, model: AGY_API_PRESETS[1].model, apiKey: '' })
  const [formError, setFormError] = React.useState('')
  const [savingKey, setSavingKey] = React.useState(null)
  const [receipt, setReceipt] = React.useState(null)

  const dialogRef = React.useRef(null)
  const baseUrlRef = React.useRef(null)
  const mountedRef = React.useRef(true)
  const receiptTimerRef = React.useRef(null)
  const busy = savingKey !== null

  const { closing, requestClose: close } = useDialogClose(() => setState({ dialog: null }))

  const showReceipt = React.useCallback((text, tone = 'ok') => {
    clearTimeout(receiptTimerRef.current)
    setReceipt({ text, tone, at: Date.now() })
    receiptTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setReceipt(null)
    }, tone === 'bad' ? 4200 : 2800)
  }, [])

  const loadModels = React.useCallback(async ({ force = false } = {}) => {
    if (!hostBridge?.listAgyModels) return
    setModelsLoading(true)
    setModelsError('')
    try {
      const list = await hostBridge.listAgyModels({ force })
      if (!mountedRef.current) return
      setModels(Array.isArray(list?.models) ? list.models : [])
      if (typeof list?.available === 'boolean') setCfg(prev => (prev ? { ...prev, agyAvailable: list.available } : prev))
    } catch (err) {
      if (mountedRef.current) setModelsError(err?.message || '读取订阅模型列表失败')
    } finally {
      if (mountedRef.current) setModelsLoading(false)
    }
  }, [hostBridge])

  const loadConfig = React.useCallback(async ({ initial = false } = {}) => {
    if (!hostBridge?.loadLlmConfig) {
      setLoadError('当前宿主没有提供模型配置接口')
      return
    }
    setLoadError('')
    try {
      const data = await hostBridge.loadLlmConfig()
      if (!mountedRef.current || !data) return
      setCfg(data)
      if (initial) {
        setTab(data.configured ? 'direct' : 'subscription')
        setForm({ baseUrl: data.baseUrl || AGY_API_PRESETS[1].baseUrl, model: data.model || AGY_API_PRESETS[1].model, apiKey: '' })
      }
      if (data.agyAvailable) void loadModels({ force: !initial })
    } catch (err) {
      if (mountedRef.current) setLoadError(err?.message || '读取模型配置失败')
    }
  }, [hostBridge, loadModels])

  React.useEffect(() => {
    mountedRef.current = true
    void loadConfig({ initial: true })
    return () => {
      mountedRef.current = false
      clearTimeout(receiptTimerRef.current)
    }
  }, [loadConfig])

  // 打开时把焦点放进弹窗，关闭后还给原来的元素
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
        if (!busy) close()
        return
      }
      if (event.key !== 'Tab') return
      const box = dialogRef.current
      if (!box) return
      const focusables = [...box.querySelectorAll('input:not(:disabled), button:not(:disabled)')].filter(el => el.offsetParent !== null)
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
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [busy, close])

  const canSend = Boolean(hostBridge?.canSendMessage?.())
  const agyAvailable = cfg ? Boolean(cfg.agyAvailable) : Boolean(hostBridge?.canRunHeadless?.())
  const view = describeAgyState(cfg, { canSend, agyAvailable, models, form })
  const grouped = React.useMemo(() => groupAgyModels(models, cfg?.agyModel || ''), [models, cfg?.agyModel])
  const isSubscriptionLive = view.engine === 'subscription' && !view.loading
  const preset = matchPreset(form.baseUrl)

  const run = async (key, task, describe, { inline = false } = {}) => {
    if (busy) return
    setSavingKey(key)
    setFormError('')
    try {
      const next = await task()
      if (!mountedRef.current) return
      if (next) setCfg(prev => ({ ...(prev ?? {}), ...next }))
      await refresh()
      if (mountedRef.current) showReceipt(describe(next ?? {}))
    } catch (err) {
      if (!mountedRef.current) return
      const message = err?.message || '保存失败'
      if (inline) setFormError(message)
      else showReceipt(message, 'bad')
    } finally {
      if (mountedRef.current) setSavingKey(null)
    }
  }

  const pickAgyModel = (id, label) => {
    if (!hostBridge?.saveAgyModel) return
    if (isSubscriptionLive && id === view.agyModel) return
    const wasDirect = view.engine === 'direct'
    void run(id || FOLLOW_KEY, () => hostBridge.saveAgyModel(id), () => {
      const name = id ? label : '跟随 agy 当前模型'
      if (wasDirect) return `已切回订阅模式 · ${name}`
      return id ? `后台直跑改用 ${name}` : '后台直跑改为跟随 agy 当前模型'
    })
  }

  const switchToSubscription = () => {
    void run('mode', () => (hostBridge?.setLlmMode ? hostBridge.setLlmMode('subscription') : hostBridge?.clearLlmConfig?.()), next => (
      next?.hasSavedKey ? '已切回订阅模式，自有 API Key 仍然保留' : '已切回订阅模式'
    ))
  }

  const saveDirect = event => {
    event.preventDefault()
    if (!hostBridge?.saveLlmConfig) return
    const wasDirect = view.engine === 'direct'
    void run('direct', () => hostBridge.saveLlmConfig({ baseUrl: form.baseUrl, model: form.model, apiKey: form.apiKey }), next => {
      setForm(prev => ({ ...prev, apiKey: '' }))
      return wasDirect ? `直连配置已更新 · ${next.model}` : `已启用自有 API 直连 · ${next.model}`
    }, { inline: true })
  }

  const clearDirect = () => {
    if (!hostBridge?.clearLlmConfig) return
    void run('clear', () => hostBridge.clearLlmConfig(), next => {
      setForm(prev => ({ ...prev, apiKey: '' }))
      return next?.configured ? '已清除保存的 Key，当前仍在用环境变量里的 Key' : '已清除保存的 Key，回到订阅模式'
    }, { inline: true })
  }

  const applyPreset = item => {
    setForm(prev => ({ ...prev, baseUrl: item.baseUrl, model: item.model }))
    setFormError('')
  }

  const focusCustomUrl = () => {
    baseUrlRef.current?.focus()
    baseUrlRef.current?.select()
  }

  const {
    containerRef: enginesRef,
    hasThumb: enginesHasThumb,
    thumbProps: enginesThumbProps,
  } = useSlidingIndicator(tab, { selector: '[aria-selected="true"]' })

  const liveTitle = view.engine === 'direct' ? cfg?.model : view.engines[0].value

  return (
    <div
      className={`ws-scrim${closing ? ' is-closing' : ''}`}
      onMouseDown={event => { if (event.target === event.currentTarget && !busy) close() }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="ws-dialog ws-md-dialog ws-am-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="AI 模型"
      >
        <header className="ws-md-head">
          <div className="ws-md-head-row">
            <div className="ws-md-heading">
              <h2 className="ws-md-title">AI 模型</h2>
              {view.loading ? (
                <span className="ws-md-live is-muted">
                  <span className="ws-md-dot is-muted" aria-hidden="true" />
                  <span>{loadError ? '读取失败' : '正在读取…'}</span>
                </span>
              ) : (
                <span className="ws-md-live">
                  <span className="ws-md-dot is-ok" aria-hidden="true" />
                  <span className="ws-md-live-k">{view.engine === 'direct' ? '自有 API 直连' : view.route.short}</span>
                  {liveTitle ? <b>{liveTitle}</b> : null}
                  {view.engine === 'direct' && view.directHost ? <em>{view.directHost}</em> : null}
                </span>
              )}
            </div>
            <div className="ws-md-head-acts">
              <button type="button" className="ws-icon-btn ws-md-close" aria-label="关闭" disabled={busy} onClick={close}>
                <DialogIcon name="close" size={15} />
              </button>
            </div>
          </div>

          <div
            ref={enginesRef}
            className={`ws-md-scenes ws-am-engines ws-seg-host${enginesHasThumb ? ' has-thumb' : ''}`}
            role="tablist"
            aria-label="模型引擎"
          >
            <span {...enginesThumbProps} className={`${enginesThumbProps.className} ws-md-scene-thumb`} />
            {view.engines.map(item => {
              const isActive = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`ws-md-scene ws-am-engine${isActive ? ' is-on' : ''}${item.isLive ? ' is-live' : ''}`}
                  onClick={() => setTab(item.id)}
                >
                  <span className="ws-md-scene-name">
                    <span>{item.label}</span>
                    {item.tag ? <span className="ws-am-engine-tag">{item.tag}</span> : null}
                  </span>
                  <span className={`ws-md-scene-val ws-am-engine-val${item.isLive ? ' is-pinned' : ' is-inherit'}`}>
                    {item.isLive ? <i className="ws-md-dot is-ok" aria-hidden="true" /> : null}
                    <span>{item.isLive ? `生效中 · ${item.value}` : item.value}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </header>

        <div className="ws-am-body">
          {loadError && !cfg ? (
            <div className="ws-md-empty">
              <span className="ws-md-empty-seal is-bad" aria-hidden="true"><DialogIcon name="alert" size={18} /></span>
              <h3>没能读取模型配置</h3>
              <p>{loadError}</p>
              <button type="button" className="ws-md-empty-btn" onClick={() => void loadConfig({ initial: true })}>
                <DialogIcon name="refresh" size={13} />
                <span>重新读取</span>
              </button>
            </div>
          ) : !cfg ? (
            <div className="ws-am-skeleton" aria-busy="true" aria-label="正在读取模型配置">
              <span className="ws-md-skel-card" />
              <span className="ws-md-skel-head" />
              <span className="ws-md-skel-row" />
              <span className="ws-md-skel-row" />
              <span className="ws-md-skel-row is-short" />
            </div>
          ) : tab === 'subscription' ? (
            <>
              <section className="ws-am-route">
                <span className="ws-am-route-seal" aria-hidden="true"><DialogIcon name={ROUTE_ICON[view.route.id]} size={16} /></span>
                <span className="ws-am-route-text">
                  <strong>{view.route.title}</strong>
                  <small>{view.route.note}</small>
                </span>
                {agyAvailable ? (
                  <button
                    type="button"
                    className={`ws-am-icon-btn${modelsLoading ? ' is-spinning' : ''}`}
                    aria-label="重新读取 agy 模型列表"
                    title="重新读取 agy 模型列表"
                    disabled={modelsLoading}
                    onClick={() => void loadModels({ force: true })}
                  >
                    <DialogIcon name="refresh" size={14} />
                  </button>
                ) : null}
              </section>

              {view.engine === 'direct' ? (
                <div className="ws-md-alert is-subtle ws-am-alert" role="status">
                  <DialogIcon name="alert" size={14} />
                  <span>现在由自有 API 直连（{cfg.model}）生效。选用下方任一模型会切回订阅模式，已保存的 Key 会保留。</span>
                  <button type="button" className="ws-am-inline-btn" disabled={busy} onClick={switchToSubscription}>
                    {savingKey === 'mode' ? <span className="ws-md-spinner" aria-label="正在切换" /> : '切回订阅'}
                  </button>
                </div>
              ) : null}

              {agyAvailable ? (
                <>
                  <button
                    type="button"
                    disabled={busy && savingKey !== FOLLOW_KEY}
                    aria-pressed={isSubscriptionLive && !view.agyModel}
                    className={`ws-md-default ws-am-follow${isSubscriptionLive && !view.agyModel ? ' is-on' : ''}`}
                    onClick={() => pickAgyModel('', '')}
                  >
                    <RadioMark selected={isSubscriptionLive && !view.agyModel} saving={savingKey === FOLLOW_KEY} />
                    <span className="ws-md-default-body">
                      <span className="ws-md-default-head"><strong>跟随 agy 当前模型</strong></span>
                      <small>不单独指定时，用 agy CLI 里设好的默认模型；那边切换，这里跟着变。</small>
                    </span>
                    {isSubscriptionLive && !view.agyModel ? <span className="ws-md-state is-on">当前生效</span> : null}
                  </button>

                  {view.agyModelMissing ? (
                    <div className="ws-md-alert is-subtle" role="status">
                      <DialogIcon name="alert" size={14} />
                      <span>之前指定的「{view.agyModel}」已不在 agy 模型列表里，后台直跑可能失败，建议改选一个。</span>
                    </div>
                  ) : null}

                  {modelsError ? (
                    <div className="ws-md-alert ws-am-alert" role="alert">
                      <DialogIcon name="alert" size={14} />
                      <span>{modelsError}</span>
                      <button type="button" className="ws-am-inline-btn is-bad" onClick={() => void loadModels({ force: true })}>重试</button>
                    </div>
                  ) : models === null ? (
                    <div className="ws-am-skeleton is-rows" aria-busy="true" aria-label="正在读取 agy 模型列表">
                      <span className="ws-md-skel-head" />
                      <span className="ws-md-skel-row" />
                      <span className="ws-md-skel-row" />
                      <span className="ws-md-skel-row is-short" />
                    </div>
                  ) : !grouped.total ? (
                    <p className="ws-am-quiet">agy 没有返回可选模型，后台直跑会用它的默认模型。</p>
                  ) : (
                    grouped.sections.map(section => (
                      <section className={`ws-am-sec is-${section.kind}`} key={section.key} style={{ '--cols': section.columns.length || 1 }}>
                        <header className="ws-am-sec-head">
                          <h3>
                            <span>{section.title}</span>
                            <span className="ws-am-sec-count">{section.count} 款</span>
                          </h3>
                        </header>
                        {section.rows.map(row => {
                          const isOn = isSubscriptionLive && row.hasSelected
                          return (
                            <div className={`ws-am-row${isOn ? ' is-on' : ''}`} key={row.key}>
                              <ElementTile seal={row.seal} isOn={isOn} />
                              <span className="ws-am-row-name" title={row.family}>{row.label}</span>
                              <span
                                className={`ws-am-cells${section.kind === 'loose' ? ' is-loose' : ''}`}
                                role="radiogroup"
                                aria-label={row.family}
                              >
                                {row.cells.map((cell, idx) => (
                                  <ModelCell
                                    key={cell?.id ?? `void-${idx}`}
                                    cell={cell ? { ...cell, isSelected: isSubscriptionLive && cell.isSelected } : null}
                                    savingKey={savingKey}
                                    busy={busy}
                                    onPick={item => pickAgyModel(item.id, formatAgyLabel(item.label))}
                                  />
                                ))}
                              </span>
                            </div>
                          )
                        })}
                      </section>
                    ))
                  )}
                </>
              ) : view.route.id === 'chat' ? (
                <div className="ws-md-empty ws-am-empty">
                  <span className="ws-md-empty-seal" aria-hidden="true"><DialogIcon name="chat" size={17} /></span>
                  <h3>模型跟着 Antigravity 对话走</h3>
                  <p>在对话输入框下方切换模型就行。装好 agy CLI 后，全屏视图还能在这里单独指定后台直跑用的模型。</p>
                  <button type="button" className="ws-md-empty-btn" onClick={() => void loadConfig()}>
                    <DialogIcon name="refresh" size={13} />
                    <span>重新检测</span>
                  </button>
                </div>
              ) : view.route.id === 'copy' ? (
                <div className="ws-md-empty ws-am-empty">
                  <span className="ws-md-empty-seal" aria-hidden="true"><DialogIcon name="terminal" size={17} /></span>
                  <h3>装好 agy CLI，就能在这里挑模型</h3>
                  <p>检测到本机 agy CLI 后，全屏视图会后台直跑任务，并可以指定订阅里的任一模型。</p>
                  <button type="button" className="ws-md-empty-btn" onClick={() => void loadConfig()}>
                    <DialogIcon name="refresh" size={13} />
                    <span>重新检测</span>
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <form className="ws-am-form" onSubmit={saveDirect}>
              <div className="ws-am-label">服务商</div>
              <div className="ws-am-presets">
                {AGY_API_PRESETS.map(item => {
                  const isOn = preset?.id === item.id
                  const { monogram } = formatProviderDisplay({ provider: item.id, name: item.label })
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={isOn}
                      disabled={busy}
                      className={`ws-am-preset${isOn ? ' is-on' : ''}`}
                      onClick={() => applyPreset(item)}
                    >
                      <span className={`ws-md-seal${isOn ? ' is-active' : ''}`} aria-hidden="true">{monogram}</span>
                      <span className="ws-am-preset-name">
                        <span>{item.label}</span>
                        <small>{hostOf(item.baseUrl)}</small>
                      </span>
                    </button>
                  )
                })}
                <button
                  type="button"
                  aria-pressed={!preset}
                  disabled={busy}
                  className={`ws-am-preset${!preset ? ' is-on' : ''}`}
                  onClick={focusCustomUrl}
                >
                  <span className={`ws-md-seal is-grid${!preset ? ' is-active' : ''}`} aria-hidden="true"><DialogIcon name="link" size={12} /></span>
                  <span className="ws-am-preset-name">
                    <span>自定义</span>
                    <small>{!preset && hostOf(form.baseUrl) ? hostOf(form.baseUrl) : 'OpenAI 兼容'}</small>
                  </span>
                </button>
              </div>

              <div className="ws-am-label">连接</div>
              <div className="ws-am-fields">
                <label className="ws-am-field">
                  <span>接口地址</span>
                  <input
                    ref={baseUrlRef}
                    type="text"
                    value={form.baseUrl}
                    readOnly={busy}
                    spellCheck={false}
                    autoComplete="off"
                    placeholder="https://api.example.com/v1"
                    onChange={event => setForm(prev => ({ ...prev, baseUrl: event.target.value }))}
                  />
                </label>
                <label className="ws-am-field">
                  <span>模型名</span>
                  <input
                    type="text"
                    value={form.model}
                    readOnly={busy}
                    spellCheck={false}
                    autoComplete="off"
                    placeholder="deepseek-chat / gpt-4o / gemini-2.5-pro"
                    onChange={event => setForm(prev => ({ ...prev, model: event.target.value }))}
                  />
                </label>
                <label className="ws-am-field">
                  <span>API Key</span>
                  <input
                    type="password"
                    value={form.apiKey}
                    readOnly={busy}
                    autoComplete="off"
                    placeholder={cfg.hasApiKey && !view.keyWillReset ? '留空沿用已保存的 Key' : 'sk-...'}
                    onChange={event => setForm(prev => ({ ...prev, apiKey: event.target.value }))}
                  />
                  {cfg.hasApiKey ? (
                    <em className={`ws-am-key-chip${view.keyWillReset ? ' is-stale' : ''}`}>
                      <DialogIcon name="lock" size={10} />
                      {cfg.hasSavedKey ? '已保存' : '环境变量'} {cfg.apiKeyHint}
                    </em>
                  ) : null}
                </label>
              </div>

              {view.keyWillReset ? (
                <p className="ws-am-hint">
                  <DialogIcon name="alert" size={13} />
                  <span>换成了另一家服务商，请重新填写这家的 API Key，旧 Key 不会沿用。</span>
                </p>
              ) : null}
              {formError ? (
                <div className="ws-md-alert" role="alert">
                  <DialogIcon name="alert" size={14} />
                  <span>{formError}</span>
                </div>
              ) : null}

              <div className="ws-am-actions">
                {cfg.hasSavedKey ? (
                  <button type="button" className="ws-am-ghost is-danger" disabled={busy} onClick={clearDirect}>
                    {savingKey === 'clear' ? '正在清除…' : '清除已保存的 Key'}
                  </button>
                ) : <span />}
                <button
                  type="submit"
                  className="ws-am-primary"
                  disabled={busy || view.needsKey || (view.engine === 'direct' && !view.dirty)}
                >
                  {savingKey === 'direct'
                    ? <><span className="ws-md-spinner" aria-hidden="true" /><span>正在保存…</span></>
                    : view.engine === 'direct' ? '保存修改' : '保存并启用直连'}
                </button>
              </div>
            </form>
          )}
        </div>

        <footer className="ws-md-foot">
          {receipt ? (
            <span key={receipt.at} className={`ws-md-foot-receipt${receipt.tone === 'bad' ? ' is-bad' : ''}`} role="status">
              <i className={`ws-md-dot ${receipt.tone === 'bad' ? 'is-bad' : 'is-ok'}`} aria-hidden="true" />
              <span>{receipt.text}</span>
            </span>
          ) : (
            <span className="ws-md-foot-meta">
              {tab === 'subscription'
                ? '订阅模式复用 Antigravity 账号额度，不需要 API Key'
                : 'Key 只保存在本机 Antigravity 专属目录，不影响 DSH 的模型设置'}
            </span>
          )}
          <span className="ws-md-foot-keys" aria-hidden="true">
            <span><kbd>Esc</kbd> 关闭</span>
          </span>
        </footer>
      </div>
    </div>
  )
}
