// src/image-ops.js
// 图库像素工具：解码、编码、居中裁切、双线性缩放；Phase 4 追加 mask 羽化与回贴。
// 依赖 pngjs/jpeg-js，运行时只能经 dist/image-ops.mjs 使用（见 scripts/build.mjs）。
import jpeg from 'jpeg-js'
import { PNG } from 'pngjs'
import { imageDimensions } from './image-meta.js'

export const MAX_PIXELS = 4096 * 3072

export function decodeImage(buffer) {
  const meta = imageDimensions(buffer)
  if (!meta) throw Object.assign(new Error('只支持 PNG 或 JPEG 图片。'), { status: 400 })
  if (!meta.width || !meta.height || meta.width * meta.height > MAX_PIXELS) {
    throw Object.assign(new Error('图片尺寸超出处理上限。'), { status: 400 })
  }
  const decoded = meta.format === 'jpeg' ? jpeg.decode(buffer, { useTArray: false }) : PNG.sync.read(buffer)
  const data = Buffer.isBuffer(decoded.data) ? decoded.data : Buffer.from(decoded.data.buffer, decoded.data.byteOffset, decoded.data.byteLength)
  return { width: decoded.width, height: decoded.height, data, format: meta.format }
}

export function encodeImage({ width, height, data }, format = 'png') {
  return format === 'jpeg'
    ? Buffer.from(jpeg.encode({ width, height, data }, 92).data)
    : PNG.sync.write({ width, height, data })
}

export function cropToAspect(src, aw, ah) {
  const target = aw / ah
  let width = src.width
  let height = src.height
  if (width / height > target) width = Math.max(1, Math.round(height * target))
  else height = Math.max(1, Math.round(width / target))
  if (width === src.width && height === src.height) return src
  const left = Math.floor((src.width - width) / 2)
  const top = Math.floor((src.height - height) / 2)
  const data = Buffer.alloc(width * height * 4)
  for (let y = 0; y < height; y++) {
    const start = ((top + y) * src.width + left) * 4
    src.data.copy(data, y * width * 4, start, start + width * 4)
  }
  return { width, height, data }
}

export function resizeBilinear(src, width, height) {
  if (src.width === width && src.height === height) return src
  const data = Buffer.alloc(width * height * 4)
  const sx = src.width / width
  const sy = src.height / height
  for (let y = 0; y < height; y++) {
    const fy = Math.max(0, (y + 0.5) * sy - 0.5)
    const y0 = Math.min(src.height - 1, Math.floor(fy))
    const y1 = Math.min(src.height - 1, y0 + 1)
    const wy = fy - y0
    for (let x = 0; x < width; x++) {
      const fx = Math.max(0, (x + 0.5) * sx - 0.5)
      const x0 = Math.min(src.width - 1, Math.floor(fx))
      const x1 = Math.min(src.width - 1, x0 + 1)
      const wx = fx - x0
      const i00 = (y0 * src.width + x0) * 4
      const i01 = (y0 * src.width + x1) * 4
      const i10 = (y1 * src.width + x0) * 4
      const i11 = (y1 * src.width + x1) * 4
      const o = (y * width + x) * 4
      for (let c = 0; c < 4; c++) {
        const top = src.data[i00 + c] * (1 - wx) + src.data[i01 + c] * wx
        const bottom = src.data[i10 + c] * (1 - wx) + src.data[i11 + c] * wx
        data[o + c] = Math.round(top * (1 - wy) + bottom * wy)
      }
    }
  }
  return { width, height, data }
}

export function fitToSize(src, width, height) {
  return resizeBilinear(cropToAspect(src, width, height), width, height)
}

export function toRatio(buffer, [aw, ah], format = 'png') {
  return encodeImage(cropToAspect(decodeImage(buffer), aw, ah), format)
}

export function hardMask(maskImage, width, height) {
  const scaled = maskImage.width === width && maskImage.height === height ? maskImage : resizeBilinear(maskImage, width, height)
  const out = new Float32Array(width * height)
  let any = false
  for (let i = 0; i < out.length; i++) {
    if (scaled.data[i * 4 + 3] >= 128) { out[i] = 1; any = true }
  }
  if (!any) throw Object.assign(new Error('请先涂出要修改的区域。'), { status: 400 })
  return out
}

function blurH(src, dst, w, h, r) {
  const div = 2 * r + 1
  for (let y = 0; y < h; y++) {
    const row = y * w
    let sum = 0
    for (let x = -r; x <= r; x++) sum += src[row + Math.min(w - 1, Math.max(0, x))]
    for (let x = 0; x < w; x++) {
      dst[row + x] = sum / div
      sum += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)]
    }
  }
}

function blurV(src, dst, w, h, r) {
  const div = 2 * r + 1
  for (let x = 0; x < w; x++) {
    let sum = 0
    for (let y = -r; y <= r; y++) sum += src[Math.min(h - 1, Math.max(0, y)) * w + x]
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = sum / div
      sum += src[Math.min(h - 1, y + r + 1) * w + x] - src[Math.max(0, y - r) * w + x]
    }
  }
}

function boxBlur(mask, w, h, r, passes = 2) {
  let a = Float32Array.from(mask)
  const b = new Float32Array(mask.length)
  for (let i = 0; i < passes; i++) { blurH(a, b, w, h, r); blurV(b, a, w, h, r) }
  return a
}

// 羽化只向内收：结果乘回硬 mask，保证涂抹区域以外的像素一个都不变。
export function featherMask(hard, w, h, radius) {
  if (radius <= 0) return Float32Array.from(hard)
  const soft = boxBlur(hard, w, h, Math.max(1, Math.round(radius / 2)))
  for (let i = 0; i < soft.length; i++) soft[i] = hard[i] ? Math.min(1, soft[i] * 2 - 1 > 0 ? soft[i] * 2 - 1 : 0.0001) : 0
  return soft
}

export function outlineMask(src, hard, { width = 6, color = [255, 0, 255] } = {}) {
  const grown = boxBlur(hard, src.width, src.height, width, 1)
  const data = Buffer.from(src.data)
  for (let i = 0; i < hard.length; i++) {
    if (!hard[i] && grown[i] > 0) data.set(color, i * 4)
  }
  return { width: src.width, height: src.height, data }
}

export function compositeMasked(base, edited, alpha) {
  const data = Buffer.from(base.data)
  for (let i = 0; i < alpha.length; i++) {
    const a = alpha[i]
    if (!a) continue
    const o = i * 4
    for (let c = 0; c < 3; c++) data[o + c] = Math.round(base.data[o + c] * (1 - a) + edited.data[o + c] * a)
  }
  return { width: base.width, height: base.height, data }
}

export function inpaintReference(originalBuffer, maskBuffer, { width } = {}) {
  const original = decodeImage(originalBuffer)
  const hard = hardMask(decodeImage(maskBuffer), original.width, original.height)
  const ring = width ?? Math.max(4, Math.round(Math.min(original.width, original.height) / 160))
  return encodeImage(outlineMask(original, hard, { width: ring }), 'png')
}

export function finishInpaint(originalBuffer, generatedBuffer, maskBuffer, { feather } = {}) {
  const original = decodeImage(originalBuffer)
  const edited = fitToSize(decodeImage(generatedBuffer), original.width, original.height)
  const hard = hardMask(decodeImage(maskBuffer), original.width, original.height)
  const radius = feather ?? Math.max(4, Math.round(Math.min(original.width, original.height) / 90))
  return encodeImage(compositeMasked(original, edited, featherMask(hard, original.width, original.height, radius)), 'png')
}
