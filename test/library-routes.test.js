// test/library-routes.test.js
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createArticle } from '../src/article.js'
import { route } from '../src/host.js'
import { Store } from '../src/store.js'

export async function setupLibrary({ fetchImpl = async () => { throw new Error('unexpected fetch') }, prepare } = {}) {
  const store = new Store(mkdtempSync(join(tmpdir(), 'ws-library-')))
  const article = createArticle({ markdown: '# 图库\n\n第一段。\n\n![截图](https://img.example.com/a.png)' })
  article.title = '图库测试稿'
  await store.update(state => { state.articles.push(article); state.currentId = article.id })
  if (prepare) await prepare({ store, article })
  const deps = { ctx: { get: () => null }, store, pipeline: { job: () => null }, fetchImpl }
  const request = async (path, payload, { contentType } = {}) => {
    const binary = Buffer.isBuffer(payload)
    const req = {
      url: `/wechat-studio/${path}`, method: payload === undefined ? 'GET' : 'POST',
      headers: binary ? { 'content-type': contentType ?? 'image/png' } : {},
      async *[Symbol.asyncIterator]() { if (payload !== undefined) yield binary ? payload : Buffer.from(JSON.stringify(payload)) },
    }
    let result
    let status = 200
    const res = {
      headers: {},
      set statusCode(value) { status = value },
      get statusCode() { return status },
      setHeader(name, value) { this.headers[name] = value },
      end(value) { result = this.headers['content-type']?.startsWith('application/json') ? JSON.parse(value) : value },
    }
    await route(deps, req, res)
    return { status, body: result }
  }
  return { store, article, request, deps }
}

test('GET library 返回正文图，空素材库也能读', async () => {
  const { request, article } = await setupLibrary()
  const { status, body } = await request('library')
  assert.equal(status, 200)
  assert.equal(body.items.length, 1)
  assert.equal(body.items[0].kind, 'body')
  assert.equal(body.items[0].articleId, article.id)
  assert.equal(body.counts.asset, 0)
  assert.deepEqual(body.jobs, [])
})

test('GET library/file 拒绝非法 ID', async () => {
  const { request } = await setupLibrary()
  const { status, body } = await request('library/file?id=../../etc/passwd')
  assert.equal(status, 400)
  assert.match(body.error, /无效的素材/)
})
