// client/canvas-mask.js
// 局部重绘的 mask：笔画数据（原图像素坐标）→ 同尺寸 PNG，alpha 通道即 mask。
export function brushRadius(width, height, scale = 1) {
  return Math.max(4, Math.round((Math.min(width, height) / 24) * scale))
}

export function maskBounds(strokes) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const stroke of strokes) {
    if (stroke.rect) {
      minX = Math.min(minX, stroke.rect.x)
      minY = Math.min(minY, stroke.rect.y)
      maxX = Math.max(maxX, stroke.rect.x + stroke.rect.w)
      maxY = Math.max(maxY, stroke.rect.y + stroke.rect.h)
      continue
    }
    for (const [x, y] of stroke.points) {
      minX = Math.min(minX, x - stroke.r)
      minY = Math.min(minY, y - stroke.r)
      maxX = Math.max(maxX, x + stroke.r)
      maxY = Math.max(maxY, y + stroke.r)
    }
  }
  return Number.isFinite(minX) ? { x: minX, y: minY, w: maxX - minX, h: maxY - minY } : null
}

export function strokesToRects(strokes) {
  return strokes.filter(stroke => stroke.rect).map(stroke => stroke.rect)
}

export function paintStrokes(ctx, strokes, fill) {
  ctx.save()
  ctx.fillStyle = fill
  ctx.strokeStyle = fill
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const stroke of strokes) {
    if (stroke.rect) {
      ctx.fillRect(stroke.rect.x, stroke.rect.y, stroke.rect.w, stroke.rect.h)
      continue
    }
    ctx.lineWidth = stroke.r * 2
    ctx.beginPath()
    stroke.points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    if (stroke.points.length === 1) ctx.lineTo(stroke.points[0][0] + 0.01, stroke.points[0][1])
    ctx.stroke()
  }
  ctx.restore()
}

export function maskDataUrl(width, height, strokes) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paintStrokes(canvas.getContext('2d'), strokes, '#000')
  return canvas.toDataURL('image/png')
}
