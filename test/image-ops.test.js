// test/image-ops.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PNG } from 'pngjs'
import { compositeMasked, cropToAspect, decodeImage, encodeImage, featherMask, finishInpaint, fitToSize, hardMask, inpaintReference, outlineMask, resizeBilinear, toRatio } from '../src/image-ops.js'

const solid = (width, height, [r, g, b]) => {
  const data = Buffer.alloc(width * height * 4)
  for (let i = 0; i < width * height; i++) data.set([r, g, b, 255], i * 4)
  return { width, height, data }
}

const maskPng = (width, height, rect) => {
  const data = Buffer.alloc(width * height * 4)
  for (let y = rect.y; y < rect.y + rect.h; y++) for (let x = rect.x; x < rect.x + rect.w; x++) data[(y * width + x) * 4 + 3] = 255
  return PNG.sync.write({ width, height, data })
}

test('decode / encode PNG 往返', () => {
  const buffer = PNG.sync.write(solid(4, 3, [10, 20, 30]))
  const image = decodeImage(buffer)
  assert.deepEqual([image.width, image.height, image.format], [4, 3, 'png'])
  assert.deepEqual([...image.data.subarray(0, 4)], [10, 20, 30, 255])
  assert.equal(decodeImage(encodeImage(image, 'jpeg')).format, 'jpeg')
})

test('cropToAspect 居中裁切到目标比例', () => {
  const out = cropToAspect(solid(200, 100, [0, 0, 0]), 1, 1)
  assert.deepEqual([out.width, out.height], [100, 100])
  const wide = cropToAspect(solid(100, 100, [0, 0, 0]), 47, 20)
  assert.deepEqual([wide.width, wide.height], [100, 43])
})

test('resizeBilinear 保持纯色不变并改变尺寸', () => {
  const out = resizeBilinear(solid(10, 10, [200, 100, 50]), 3, 7)
  assert.deepEqual([out.width, out.height], [3, 7])
  assert.deepEqual([...out.data.subarray(0, 4)], [200, 100, 50, 255])
})

test('fitToSize = 先裁比例再缩放', () => {
  const out = fitToSize(solid(300, 100, [1, 2, 3]), 64, 64)
  assert.deepEqual([out.width, out.height], [64, 64])
})

test('toRatio 输出指定比例的 PNG', () => {
  const buffer = PNG.sync.write(solid(160, 90, [5, 5, 5]))
  const out = decodeImage(toRatio(buffer, [1, 1]))
  assert.equal(out.width, out.height)
  assert.equal(out.format, 'png')
})

test('超大图片在解码前被拒绝', () => {
  const header = PNG.sync.write(solid(1, 1, [0, 0, 0]))
  header.writeUInt32BE(50_000, 16)
  header.writeUInt32BE(50_000, 20)
  assert.throws(() => decodeImage(header), /图片尺寸超出/)
})

test('hardMask 取 alpha 并二值化，空 mask 报错', () => {
  const mask = hardMask(decodeImage(maskPng(10, 10, { x: 2, y: 2, w: 3, h: 3 })), 10, 10)
  assert.equal(mask.reduce((sum, v) => sum + v, 0), 9)
  assert.throws(() => hardMask(decodeImage(maskPng(4, 4, { x: 0, y: 0, w: 0, h: 0 })), 4, 4), /先涂出/)
})

test('featherMask 只在 mask 内部渐变，外部严格为 0', () => {
  const hard = hardMask(decodeImage(maskPng(40, 40, { x: 10, y: 10, w: 20, h: 20 })), 40, 40)
  const soft = featherMask(hard, 40, 40, 4)
  assert.equal(soft[5 * 40 + 5], 0)
  assert.equal(soft[10 * 40 + 9], 0)
  assert.ok(soft[20 * 40 + 20] > 0.99)
  assert.ok(soft[10 * 40 + 10] > 0 && soft[10 * 40 + 10] < 1)
})

test('finishInpaint：mask 外像素与原图逐字节相同', () => {
  const original = PNG.sync.write(solid(40, 20, [10, 20, 30]))
  const generated = PNG.sync.write(solid(80, 40, [250, 0, 0]))
  const out = decodeImage(finishInpaint(original, generated, maskPng(40, 20, { x: 10, y: 5, w: 10, h: 10 }), { feather: 2 }))
  assert.deepEqual([out.width, out.height], [40, 20])
  assert.deepEqual([...out.data.subarray(0, 4)], [10, 20, 30, 255])
  const center = (12 * 40 + 15) * 4
  assert.ok(out.data[center] > 200)
})

test('inpaintReference 在 mask 外围画出品红描边', () => {
  const original = PNG.sync.write(solid(40, 40, [0, 0, 0]))
  const ref = decodeImage(inpaintReference(original, maskPng(40, 40, { x: 15, y: 15, w: 10, h: 10 }), { width: 3 }))
  const ring = (13 * 40 + 20) * 4
  assert.deepEqual([...ref.data.subarray(ring, ring + 3)], [255, 0, 255])
  const inside = (20 * 40 + 20) * 4
  assert.deepEqual([...ref.data.subarray(inside, inside + 3)], [0, 0, 0])
  void compositeMasked
  void outlineMask
})
