// src/image-library.js
// 图库素材库：<root>/images/<uuid>.<png|jpeg> + images/index.json。只存不属于任何文章的图、精修版本与版本链。
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { JsonStore } from './store.js'

export const LIBRARY_EMPTY = { v: 1, assets: [] }
export const LIBRARY_FORMATS = ['png', 'jpeg']
export const LIBRARY_MIME = { png: 'image/png', jpeg: 'image/jpeg' }
export const ASSET_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

const stores = new WeakMap()

export function libraryStoreFor(store) {
  if (!stores.has(store)) stores.set(store, new JsonStore(join(store.root, 'images'), { file: 'index.json', empty: LIBRARY_EMPTY }))
  return stores.get(store)
}

export function assertAssetId(id) {
  if (!ASSET_ID_RE.test(String(id ?? ''))) throw Object.assign(new Error('无效的素材 ID。'), { status: 400 })
}

export function findAsset(state, id) {
  const asset = (state.assets ?? []).find(item => item.id === id)
  if (!asset) throw Object.assign(new Error('这张素材不存在或已删除。'), { status: 404 })
  return asset
}

export async function readLibraryFile(root, id, format) {
  assertAssetId(id)
  if (!LIBRARY_FORMATS.includes(format)) throw Object.assign(new Error('无效的素材格式。'), { status: 400 })
  try {
    return await readFile(join(root, 'images', `${id}.${format}`))
  } catch (err) {
    if (err.code === 'ENOENT') throw Object.assign(new Error('素材文件不存在。'), { status: 404 })
    throw err
  }
}
