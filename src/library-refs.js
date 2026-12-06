// src/library-refs.js
// 把任意 ImageRef 解析成原始图片字节。正文远程图走受限下载：禁止重定向、限时、限大小、校验魔数。
import { coverRuns } from './duplicate-article.js'
import { readCover } from './cover.js'
import { readInlineImage } from './inline-assets.js'
import { detectImageFormat } from './image-meta.js'
import { findAsset, LIBRARY_LIMITS, readLibraryFile } from './image-library.js'
import { markdownImageDestinations } from './markdown-images.js'
import { readPrepAsset } from './prep.js'

const PREP_RE = /^prep-assets[/\\]([0-9a-f-]{36})\.(png|jpg|gif|webp)$/i

function article404(articles, id) {
  const article = (articles ?? []).find(item => item.id === id && !item.archivedAt)
  if (!article) throw Object.assign(new Error('图片所属文章不存在或已归档。'), { status: 404 })
  return article
}

export function bodySource(article, blockId, index) {
  const block = article.blocks.find(item => item.id === blockId)
  if (!block) throw Object.assign(new Error('这张正文图片所在的段落已经不在了。'), { status: 409 })
  const found = markdownImageDestinations(block.text)[index]
  if (!found) throw Object.assign(new Error('这张正文图片已经被改动，请刷新图库。'), { status: 409 })
  return { block, src: found.src }
}

async function fetchRemote(url, fetchImpl) {
  if (!/^https:\/\//i.test(url)) throw Object.assign(new Error('只支持 https 图片链接。'), { status: 400 })
  const res = await fetchImpl(url, { redirect: 'error', signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw Object.assign(new Error(`图片下载失败（${res.status}），链接可能已失效。`), { status: 409 })
  const declared = Number(res.headers.get('content-length') ?? 0)
  if (declared > LIBRARY_LIMITS.maxBytes) throw Object.assign(new Error('图片超过 24 MB。'), { status: 400 })
  const buffer = Buffer.from(await res.arrayBuffer())
  if (buffer.length > LIBRARY_LIMITS.maxBytes) throw Object.assign(new Error('图片超过 24 MB。'), { status: 400 })
  if (!detectImageFormat(buffer)) throw Object.assign(new Error('这张图片不是 PNG 或 JPEG，暂时不能精修。'), { status: 400 })
  return buffer
}

/** @param {{ root: string, articles: object[], library: object, fetchImpl: Function }} ctx */
export async function readRefImage(ctx, ref) {
  switch (ref?.kind) {
    case 'asset': {
      const asset = findAsset(ctx.library, ref.assetId)
      return readLibraryFile(ctx.root, asset.id, asset.format)
    }
    case 'cover': {
      const article = article404(ctx.articles, ref.articleId)
      const run = coverRuns(article).find(item => item.images?.some(image => image.id === ref.imageId))
      if (!run) throw Object.assign(new Error('这篇文章没有这张封面。'), { status: 404 })
      return readCover(ctx.root, ref.imageId, run.format ?? 'png')
    }
    case 'inline': {
      const article = article404(ctx.articles, ref.articleId)
      const diagram = article.inlineDiagrams?.find(item => item.id === ref.diagramId)
      if (!diagram?.assetId) throw Object.assign(new Error('这条插图还没有生成图片。'), { status: 404 })
      return readInlineImage(ctx.root, diagram.assetId, 'png')
    }
    case 'body': {
      const article = article404(ctx.articles, ref.articleId)
      const { src } = bodySource(article, ref.blockId, ref.index)
      const prep = PREP_RE.exec(src)
      if (prep) {
        const { buffer } = await readPrepAsset(ctx.root, prep[1].toLowerCase(), prep[2].toLowerCase())
        if (!detectImageFormat(buffer)) throw Object.assign(new Error('这张图片不是 PNG 或 JPEG，暂时不能精修。'), { status: 400 })
        return buffer
      }
      return fetchRemote(src, ctx.fetchImpl)
    }
    default:
      throw Object.assign(new Error('无效的图片引用。'), { status: 400 })
  }
}

export function toDataUrl(buffer) {
  const format = detectImageFormat(buffer)
  if (!format) throw Object.assign(new Error('只支持 PNG 或 JPEG 图片。'), { status: 400 })
  return `data:image/${format};base64,${buffer.toString('base64')}`
}
