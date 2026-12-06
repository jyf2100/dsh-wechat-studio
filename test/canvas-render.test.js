// test/canvas-render.test.js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drawLayer } from '../client/canvas-render.js'

function fakeContext() {
  const calls = []
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key === 'calls') return calls
      if (key in target) return target[key]
      return (...args) => calls.push([key, ...args])
    },
    set(target, key, value) { calls.push([`set:${String(key)}`, value]); target[key] = value; return true },
  })
  return ctx
}

test('编号标签画圆底白字', () => {
  const ctx = fakeContext()
  drawLayer(ctx, { type: 'label', x: 10, y: 10, r: 14, n: 3, color: '#C9643E' })
  const names = ctx.calls.map(call => call[0])
  assert.ok(names.includes('arc'))
  assert.deepEqual(ctx.calls.find(call => call[0] === 'fillText').slice(1, 2), ['3'])
  assert.ok(ctx.calls.some(call => call[0] === 'set:fillStyle' && call[1] === '#FFFFFF'))
})

test('箭头画线身与箭头头部', () => {
  const ctx = fakeContext()
  drawLayer(ctx, { type: 'arrow', x1: 0, y1: 0, x2: 100, y2: 0, stroke: 4, color: '#1B1A17' })
  assert.ok(ctx.calls.filter(call => call[0] === 'lineTo').length >= 3)
})

test('白色文字带深色描边保证可读', () => {
  const ctx = fakeContext()
  drawLayer(ctx, { type: 'text', x: 0, y: 40, text: '看这里', size: 32, weight: 600, color: '#FFFFFF' })
  assert.ok(ctx.calls.some(call => call[0] === 'strokeText'))
})
