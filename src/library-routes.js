// src/library-routes.js
// /wechat-studio/library/* 接口。host.js 在 route() 开头分流到这里，避免继续膨胀 host.js。
import { buildLibraryView } from './library-aggregate.js'
import { assertAssetId, findAsset, LIBRARY_MIME, libraryStoreFor, readLibraryFile } from './image-library.js'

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

// Task 10 会把这个实现替换成真正的任务表
export function listLibraryJobs() {
  return []
}

async function handleLibrary(deps, req, res, path, url, { json }) {
  const { store } = deps
  if (req.method === 'GET') {
    if (path === 'library') return json(res, 200, await libraryView(deps))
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
    return json(res, 404, { error: '没有这个接口' })
  }
  return json(res, 404, { error: '没有这个接口' })
}

export async function routeLibrary(deps, req, res, path, url, helpers) {
  try {
    return await handleLibrary(deps, req, res, path, url, helpers)
  } catch (err) {
    if (res.headersSent) return res.end()
    return helpers.json(res, err.status || 500, { error: err.message, ...(err.code ? { code: err.code } : {}) })
  }
}
