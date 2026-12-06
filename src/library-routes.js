// src/library-routes.js
// /wechat-studio/library/* 接口。host.js 在 route() 开头分流到这里，避免继续膨胀 host.js。
import { buildLibraryView, refKey } from './library-aggregate.js'
import { addAssetRecord, assertAssetId, findAsset, LIBRARY_LIMITS, LIBRARY_MIME, libraryStoreFor, readLibraryFile, removeAssetRecord, removeLibraryFile, saveLibraryFile } from './image-library.js'
import { listLibraryJobs as jobsOf, startLibraryGeneration, validateGenerateInput } from './library-jobs.js'

export function isLibraryPath(path) {
  return path === 'library' || path.startsWith('library/')
}

export async function libraryView(deps) {
  const [state, library] = await Promise.all([deps.store.read(), libraryStoreFor(deps.store).read()])
  return buildLibraryView({
    articles: state.articles,
    assets: library.assets,
    jobs: listLibraryJobs(deps.store),
    problems: deps.store.failedArticleIds?.size ?? 0,
  })
}

export function listLibraryJobs(store) {
  return jobsOf(store)
}

function parseParentParam(raw) {
  if (!raw) return null
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw Object.assign(new Error('父图引用无效。'), { status: 400 })
  }
  refKey(parsed)
  return parsed
}

async function handleLibrary(deps, req, res, path, url, helpers) {
  const { store } = deps
  if (req.method === 'GET') {
    if (path === 'library') return helpers.json(res, 200, await libraryView(deps))
    if (path === 'library/file') {
      const id = String(url.searchParams.get('id') ?? '').toLowerCase()
      assertAssetId(id)
      const asset = findAsset(await libraryStoreFor(store).read(), id)
      const buffer = await readLibraryFile(store.root, asset.id, asset.format)
      res.setHeader('content-type', LIBRARY_MIME[asset.format])
      res.setHeader('cache-control', 'private, max-age=31536000, immutable')
      res.setHeader('x-content-type-options', 'nosniff')
      if (url.searchParams.has('download')) {
        res.setHeader('content-disposition', `attachment; filename="library-${asset.id.slice(0, 8)}.${asset.format === 'jpeg' ? 'jpg' : 'png'}"`)
      }
      return res.end(buffer)
    }
    return helpers.json(res, 404, { error: '没有这个接口' })
  }
  if (req.method !== 'POST') return helpers.json(res, 405, { error: '不支持的请求方法' })
  if (path === 'library/upload') {
    const buffer = await helpers.readBuffer(req, LIBRARY_LIMITS.maxBytes)
    const origin = url.searchParams.get('origin') ?? 'upload'
    if (!['upload', 'refine'].includes(origin)) return helpers.json(res, 400, { error: '素材来源无效。' })
    const parentRef = parseParentParam(url.searchParams.get('parent'))
    const file = await saveLibraryFile(store.root, buffer)
    await libraryStoreFor(store).update(state => addAssetRecord(state, { file, origin, parentRef }))
    return helpers.json(res, 200, await libraryView(deps))
  }
  const body = await helpers.readJson(req)
  switch (path) {
    case 'library/generate': {
      const input = await validateGenerateInput(deps, body)
      await startLibraryGeneration(deps, input)
      return helpers.json(res, 200, await libraryView(deps))
    }
    case 'library/delete': {
      const removed = await libraryStoreFor(store).update(state => removeAssetRecord(state, body.assetId))
      await removeLibraryFile(store.root, removed.id, removed.format)
      return helpers.json(res, 200, await libraryView(deps))
    }
    default:
      return helpers.json(res, 404, { error: '没有这个接口' })
  }
}

export async function routeLibrary(deps, req, res, path, url, helpers) {
  try {
    return await handleLibrary(deps, req, res, path, url, helpers)
  } catch (err) {
    if (res.headersSent) return res.end()
    return helpers.json(res, err.status || 500, { error: err.message, ...(err.code ? { code: err.code } : {}) })
  }
}
