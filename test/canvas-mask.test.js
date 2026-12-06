// test/canvas-mask.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { brushRadius, maskBounds, strokesToRects } from '../client/canvas-mask.js'

test('brushRadius 跟随短边并可调', () => {
  assert.equal(brushRadius(2400, 1200), 50)
  assert.equal(brushRadius(2400, 1200, 2), 100)
  assert.equal(brushRadius(100, 100, 0.1), 4)
})

test('maskBounds 计算涂抹范围，空涂抹返回 null', () => {
  assert.equal(maskBounds([]), null)
  assert.deepEqual(maskBounds([{ points: [[10, 10], [20, 30]], r: 5 }]), { x: 5, y: 5, w: 20, h: 30 })
})

test('矩形涂抹转成统一的笔画结构', () => {
  assert.deepEqual(strokesToRects([{ rect: { x: 1, y: 2, w: 3, h: 4 } }]), [{ x: 1, y: 2, w: 3, h: 4 }])
})
