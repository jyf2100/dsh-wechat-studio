// test/library-jobs.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PNG } from 'pngjs'
import { updateSettings } from '../src/settings.js'
import { buildLibraryPrompt, libraryImageOptions } from '../src/library-jobs.js'
import { setupLibrary } from './library-routes.test.js'

const png = PNG.sync.write({ width: 320, height: 180, data: Buffer.alloc(320 * 180 * 4, 120) })
const arkOk = async () => ({ ok: true, status: 200, json: async () => ({ data: [{ b64_json: png.toString('base64') }] }) })

async function waitJobs(request) {
  for (let i = 0; i < 200; i++) {
    const { body } = await request('library')
    if (!body.jobs.some(job => job.status === 'running')) return body
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  assert.fail('生图任务未结束')
}

test('libraryImageOptions 按提供方给出尺寸参数', () => {
  assert.deepEqual(libraryImageOptions('ark', 'inline'), { resolution: '2048x1152', size: '2048x1152' })
  assert.deepEqual(libraryImageOptions('bailian', 'cover'), { resolution: '2048*872', size: '2048*872' })
  assert.deepEqual(libraryImageOptions('gemini', 'square'), { resolution: '2K', size: '2K', aspectRatio: '1:1' })
  assert.equal(libraryImageOptions('chatgpt-sub', 'portrait').aspectRatio, '3:4')
  assert.throws(() => libraryImageOptions('ark', 'weird'), /比例无效/)
})

test('buildLibraryPrompt 拼风格与比例说明', () => {
  const prompt = buildLibraryPrompt({ prompt: '宣纸上的蓝鲸', aspect: 'cover', style: { content: 'STYLE BODY', guidance: 'USE GENTLY' }, hasReference: true })
  assert.match(prompt, /STYLE BODY/)
  assert.match(prompt, /USE GENTLY/)
  assert.match(prompt, /宣纸上的蓝鲸/)
  assert.match(prompt, /2\.35:1/)
  assert.match(prompt, /reference image/i)
})

test('文生图成功后进入素材库，比例被裁成 1:1', async () => {
  const { request, store } = await setupLibrary({ fetchImpl: arkOk })
  await updateSettings(store.root, { arkKey: 'k' })
  const started = await request('library/generate', { prompt: '宣纸上的蓝鲸', aspect: 'square', count: 2 })
  assert.equal(started.status, 200, started.body.error)
  const done = await waitJobs(request)
  const assets = done.items.filter(item => item.kind === 'asset')
  assert.equal(assets.length, 2)
  assert.equal(assets[0].width, assets[0].height)
  assert.equal(assets[0].origin, 'generate')
  assert.equal(done.jobs[0].status, 'succeeded')
})

test('参数校验：空提示词、张数越界、未配置凭证', async () => {
  const { request, store } = await setupLibrary({ fetchImpl: arkOk })
  assert.match((await request('library/generate', { prompt: '  ', aspect: 'square' })).body.error, /提示词/)
  await updateSettings(store.root, { arkKey: 'k' })
  assert.match((await request('library/generate', { prompt: 'x', aspect: 'square', count: 5 })).body.error, /1 至 4/)
})

test('生图失败不入库，错误留在任务上', async () => {
  const failing = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'bad prompt' } }) })
  const { request, store } = await setupLibrary({ fetchImpl: failing })
  await updateSettings(store.root, { arkKey: 'k' })
  await request('library/generate', { prompt: '蓝鲸', aspect: 'inline', count: 1 })
  const done = await waitJobs(request)
  assert.equal(done.items.filter(item => item.kind === 'asset').length, 0)
  assert.equal(done.jobs[0].status, 'failed')
  assert.ok(done.jobs[0].errors[0])
})

test('上传本地图片进入素材库并返回 uploadedAssetId', async () => {
  const { request } = await setupLibrary()
  const { status, body } = await request('library/upload?origin=upload', png)
  assert.equal(status, 200, body.error)
  assert.equal(body.items.filter(item => item.kind === 'asset').length, 1)
  assert.equal(body.uploadedAssetId, body.items.find(item => item.kind === 'asset').ref.assetId)
})

test('删除素材同时删除文件', async () => {
  const { request } = await setupLibrary()
  const { body } = await request('library/upload?origin=upload', png)
  const id = body.items.find(item => item.kind === 'asset').ref.assetId
  const after = await request('library/delete', { assetId: id })
  assert.equal(after.body.items.filter(item => item.kind === 'asset').length, 0)
  assert.equal((await request(`library/file?id=${id}`)).status, 404)
})

test('图生图失败保留完整重试参数（referenceRef / styleId / bindTo）', async () => {
  const failing = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'bad' } }) })
  const { request, store, article } = await setupLibrary({ fetchImpl: failing })
  await updateSettings(store.root, { arkKey: 'k' })
  const up = await request('library/upload?origin=upload', png)
  const ref = { kind: 'asset', assetId: up.body.uploadedAssetId }
  await request('library/generate', {
    prompt: '改成黄昏', aspect: 'cover', count: 1,
    referenceRef: ref,
    bindTo: { target: 'cover', articleId: article.id },
  })
  const done = await waitJobs(request)
  assert.equal(done.jobs[0].kind, 'img2img')
  assert.deepEqual(done.jobs[0].referenceRef, ref)
  assert.deepEqual(done.jobs[0].bindTo, { target: 'cover', articleId: article.id, blockId: null, bagId: null })
})

test('无效的预绑定目标在调用付费生图前被拦截', async () => {
  let calls = 0
  const countingArk = async (...args) => { calls += 1; return arkOk(...args) }
  const { request, store, article } = await setupLibrary({ fetchImpl: countingArk })
  await updateSettings(store.root, { arkKey: 'k' })
  await store.update(state => { state.articles.find(item => item.id === article.id).archivedAt = new Date().toISOString() })
  const archivedRes = await request('library/generate', {
    prompt: '蓝鲸', aspect: 'cover', count: 1,
    bindTo: { target: 'cover', articleId: article.id },
  })
  assert.equal(archivedRes.status, 409)
  assert.equal(calls, 0)

  const missingBag = await request('library/generate', {
    prompt: '蓝鲸', aspect: 'square', count: 1,
    bindTo: { target: 'bag', bagId: 'missing-bag-id' },
  })
  assert.equal(missingBag.status, 404)
  assert.equal(calls, 0)
})

test('生图预选 bindTo: inline 完成后自动绑定到指定段落', async () => {
  const { request, store, article } = await setupLibrary({ fetchImpl: arkOk })
  await updateSettings(store.root, { arkKey: 'k' })
  const blockId = article.blocks[0].id
  const started = await request('library/generate', {
    prompt: '概念图', aspect: 'inline', count: 1,
    bindTo: { target: 'inline', articleId: article.id, blockId },
  })
  assert.equal(started.status, 200, started.body.error)
  const done = await waitJobs(request)
  assert.equal(done.jobs[0].status, 'succeeded')
  const saved = (await store.read()).articles.find(item => item.id === article.id)
  assert.ok(saved.inlineDiagrams?.some(d => d.source === 'library' && d.anchorId === blockId))
})
