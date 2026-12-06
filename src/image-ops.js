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
