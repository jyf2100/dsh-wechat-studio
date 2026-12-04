import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeAgyState, elementSeal, formatAgyLabel, groupAgyModels, matchPreset, subscriptionRoute } from '../client/agy-model-dialog-model.js'

const AGY_MODELS = [
  ['gemini-4-neon-high', 'Gemini 4 Neon (High)'],
  ['gemini-4-neon-xhigh', 'Gemini 4 Neon (XHigh)'],
  ['gemini-4-neon-medium', 'Gemini 4 Neon (Medium)'],
  ['gemini-4-neon-low', 'Gemini 4 Neon (Low)'],
  ['gemini-4-carbon-medium', 'Gemini 4 Carbon (Medium)'],
  ['gemini-4-carbon-high', 'Gemini 4 Carbon (High)'],
  ['gemini-4-carbon-low', 'Gemini 4 Carbon (Low)'],
  ['gemini-4-hydrogen-high', 'Gemini 4 Hydrogen (High)'],
  ['gemini-4-hydrogen-xhigh', 'Gemini 4 Hydrogen (XHigh)'],
  ['gemini-4-hydrogen-medium', 'Gemini 4 Hydrogen (Medium)'],
  ['gemini-4-hydrogen-low', 'Gemini 4 Hydrogen (Low)'],
  ['orchestrator-neon', 'Orchestrator (Neon)'],
  ['orchestrator-carbon', 'Orchestrator (Carbon)'],
].map(([id, label]) => ({ id, label }))

test('groupAgyModels: same-prefix leveled families share one aligned matrix, the rest fall into 其他模型', () => {
  const { sections, total, selected } = groupAgyModels(AGY_MODELS, 'gemini-4-carbon-high')
  assert.equal(total, 13)
  assert.equal(selected.id, 'gemini-4-carbon-high')
  assert.deepEqual(sections.map(s => [s.kind, s.title, s.count]), [['matrix', 'Gemini 4', 11], ['loose', '其他模型', 2]])

  const matrix = sections[0]
  assert.deepEqual(matrix.columns, ['Low', 'Medium', 'High', 'XHigh'])
  assert.deepEqual(matrix.rows.map(r => r.label), ['Neon', 'Carbon', 'Hydrogen'])
  // Carbon has no XHigh: the slot stays empty so columns line up
  const carbon = matrix.rows[1]
  assert.deepEqual(carbon.cells.map(c => c?.text ?? null), ['Low', 'Medium', 'High', null])
  assert.equal(carbon.hasSelected, true)
  assert.equal(carbon.cells[2].isSelected, true)
  assert.deepEqual(carbon.seal, { symbol: 'C', number: 6, isElement: true })
  // Neon's variants arrive out of order and are sorted by level
  assert.deepEqual(matrix.rows[0].cells.map(c => c.id), ['gemini-4-neon-low', 'gemini-4-neon-medium', 'gemini-4-neon-high', 'gemini-4-neon-xhigh'])

  const loose = sections[1]
  assert.deepEqual(loose.rows.map(r => r.label), ['Orchestrator'])
  assert.deepEqual(loose.rows[0].cells.map(c => c.text), ['Neon', 'Carbon'])
  assert.equal(loose.rows[0].seal.isElement, false)
})

test('groupAgyModels: unlabeled or single-family lists degrade to plain rows', () => {
  const { sections } = groupAgyModels([{ id: 'x-1' }, { id: 'claude-sonnet', label: 'Claude Sonnet 4.5' }, { id: 'g-low', label: 'Gemini 4 Neon (Low)' }], '')
  assert.equal(sections.length, 1)
  assert.equal(sections[0].kind, 'loose')
  assert.equal(sections[0].title, '订阅模型')
  assert.deepEqual(sections[0].rows.map(r => [r.label, r.cells.map(c => c.text)]), [
    ['x-1', ['选用']],
    ['Claude Sonnet 4.5', ['选用']],
    ['Gemini 4 Neon', ['Low']],
  ])
  assert.deepEqual(groupAgyModels(null).sections, [])
})

test('elementSeal / formatAgyLabel / matchPreset', () => {
  assert.deepEqual(elementSeal('Hydrogen'), { symbol: 'H', number: 1, isElement: true })
  assert.deepEqual(elementSeal('Gemini 4 Neon'), { symbol: 'Ne', number: 10, isElement: true })
  assert.equal(elementSeal('Orchestrator').number, null)
  assert.equal(formatAgyLabel('Gemini 4 Neon (Medium)'), 'Gemini 4 Neon · Medium')
  assert.equal(formatAgyLabel('plain-id'), 'plain-id')
  assert.equal(matchPreset('https://api.deepseek.com/v1/').id, 'deepseek')
  assert.equal(matchPreset('https://example.com/v1'), null)
})

test('subscriptionRoute: sidebar chat beats agy CLI beats copy fallback', () => {
  assert.equal(subscriptionRoute({ canSend: true, agyAvailable: true }).id, 'chat')
  assert.match(subscriptionRoute({ canSend: true, agyAvailable: true }).note, /全屏视图后台直跑时生效/)
  assert.equal(subscriptionRoute({ canSend: false, agyAvailable: true }).id, 'cli')
  assert.equal(subscriptionRoute({ canSend: false, agyAvailable: false }).id, 'copy')
})

test('describeAgyState: engine tray, missing agy model and direct form checks', () => {
  assert.equal(describeAgyState(null).loading, true)
  assert.deepEqual(describeAgyState(null).engines.map(e => e.value), ['读取中', '读取中'])

  const sub = describeAgyState(
    { configured: false, agyModel: 'gemini-4-neon-medium', hasApiKey: true, hasSavedKey: true, baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    { agyAvailable: true, models: AGY_MODELS },
  )
  assert.equal(sub.engine, 'subscription')
  assert.equal(sub.agyModelLabel, 'Gemini 4 Neon · Medium')
  assert.deepEqual(sub.engines.map(e => [e.value, e.isLive]), [['Gemini 4 Neon · Medium', true], ['已保存，未启用', false]])
  assert.equal(sub.agyModelMissing, false)

  // Without agy CLI the task runs in the chat, so a saved agy model must not be shown as live
  const chatOnly = describeAgyState({ configured: false, agyModel: 'gemini-4-neon-medium' }, { canSend: true, agyAvailable: false })
  assert.equal(chatOnly.agyModelLabel, '')
  assert.equal(chatOnly.engines[0].value, '跟随对话所选模型')

  const missing = describeAgyState({ configured: false, agyModel: 'retired-model' }, { agyAvailable: true, models: AGY_MODELS })
  assert.equal(missing.agyModelMissing, true)
  assert.equal(describeAgyState({ configured: false, agyModel: 'retired-model' }, { agyAvailable: true, models: null }).agyModelMissing, false)

  const cfg = { configured: true, baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', hasApiKey: true, hasSavedKey: true }
  const clean = describeAgyState(cfg, { form: { baseUrl: 'https://api.deepseek.com/v1/', model: 'deepseek-chat', apiKey: '' } })
  assert.equal(clean.engine, 'direct')
  assert.equal(clean.directHost, 'api.deepseek.com')
  assert.equal(clean.engines[1].value, 'deepseek-chat')
  assert.equal(clean.dirty, false)
  assert.equal(clean.keyWillReset, false)

  // Switching to another provider without typing a key: the backend refuses to reuse the old key
  const moved = describeAgyState(cfg, { form: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o', apiKey: '' } })
  assert.equal(moved.dirty, true)
  assert.equal(moved.keyWillReset, true)
  assert.equal(moved.needsKey, true)
  assert.equal(describeAgyState(cfg, { form: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o', apiKey: 'sk-new' } }).needsKey, false)
  assert.equal(describeAgyState({ configured: false, hasApiKey: false }, { form: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', apiKey: '' } }).needsKey, true)
  assert.equal(describeAgyState(cfg, { form: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o', apiKey: 'sk-new' } }).keyWillReset, false)
})
