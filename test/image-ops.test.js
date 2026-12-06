// test/image-ops.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PNG } from 'pngjs'
import { cropToAspect, decodeImage, encodeImage, fitToSize, resizeBilinear, toRatio } from '../src/image-ops.js'

const solid = (width, height, [r, g, b]) => {
  const data = Buffer.alloc(width * height * 4)
  for (let i = 0; i < width * height; i++) data.set([r, g, b, 255], i * 4)
  return { width, height, data }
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
