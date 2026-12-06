// test/library-refs.test.js
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { PNG } from 'pngjs'
import { createArticle } from '../src/article.js'
import { saveInlineImage } from '../src/inline-assets.js'
import { addAssetRecord, LIBRARY_EMPTY, saveLibraryFile } from '../src/image-library.js'
import { readRefImage, toDataUrl } from '../src/library-refs.js'

const png = PNG.sync.write({ width: 2, height: 2, data: Buffer.alloc(16, 90) })

test('读取插图、素材与远程正文图', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ws-refs-'))
  const article = createArticle({ markdown: '# t\n\n段落\n\n![x](https://img.example.com/a.png)' })
  const assetId = await saveInlineImage(root, png)
  article.inlineDiagrams = [{ id: 'd1', anchorId: article.blocks[0].id, status: 'generated', assetId, format: 'png' }]
  const library = structuredClone(LIBRARY_EMPTY)
  const file = await saveLibraryFile(root, png)
  addAssetRecord(library, { file, origin: 'generate' })
  const fetchImpl = async url => {
    assert.equal(url, 'https://img.example.com/a.png')
    return new Response(png, { headers: { 'content-type': 'image/png' } })
  }
  const ctx = { root, articles: [article], library, fetchImpl }
  assert.deepEqual(await readRefImage(ctx, { kind: 'inline', articleId: article.id, diagramId: 'd1' }), png)
  assert.deepEqual(await readRefImage(ctx, { kind: 'asset', assetId: file.id }), png)
  assert.deepEqual(await readRefImage(ctx, { kind: 'body', articleId: article.id, blockId: article.blocks[1].id, index: 0 }), png)
  assert.match(toDataUrl(png), /^data:image\/png;base64,/)
})

test('远程图片不是图片时报错', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ws-refs-'))
  const article = createArticle({ markdown: '# t\n\n![x](https://img.example.com/a.png)' })
  const ctx = { root, articles: [article], library: structuredClone(LIBRARY_EMPTY), fetchImpl: async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }) }
  await assert.rejects(readRefImage(ctx, { kind: 'body', articleId: article.id, blockId: article.blocks[0].id, index: 0 }), /不是 PNG 或 JPEG/)
})
