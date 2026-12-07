// client/canvas-render.js
// 把标注图层画到任意 2D context 上；屏幕预览与导出共用，保证所见即所得。
const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif'

export function drawLayer(ctx, layer) {
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  if (layer.type === 'rect') {
    ctx.strokeStyle = layer.color
    ctx.lineWidth = layer.stroke
    ctx.strokeRect(layer.x, layer.y, layer.w, layer.h)
  } else if (layer.type === 'arrow') {
    const { x1, y1, x2, y2, stroke } = layer
    const angle = Math.atan2(y2 - y1, x2 - x1)
    const head = stroke * 4.5
    ctx.strokeStyle = layer.color
    ctx.fillStyle = layer.color
    ctx.lineWidth = stroke
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2 - Math.cos(angle) * head * 0.8, y2 - Math.sin(angle) * head * 0.8)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(x2, y2)
    ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 7), y2 - head * Math.sin(angle - Math.PI / 7))
    ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 7), y2 - head * Math.sin(angle + Math.PI / 7))
    ctx.closePath()
    ctx.fill()
  } else if (layer.type === 'label') {
    ctx.fillStyle = layer.color
    ctx.beginPath()
    ctx.arc(layer.x, layer.y, layer.r, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `700 ${Math.round(layer.r * 1.15)}px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(layer.n), layer.x, layer.y + layer.r * 0.04)
  } else if (layer.type === 'text') {
    ctx.font = `${layer.weight} ${layer.size}px ${FONT}`
    ctx.textBaseline = 'alphabetic'
    ctx.lineWidth = Math.max(2, layer.size / 9)
    ctx.strokeStyle = layer.color === '#FFFFFF' ? 'rgba(27,26,23,0.85)' : 'rgba(255,255,255,0.9)'
    ctx.strokeText(layer.text, layer.x, layer.y)
    ctx.fillStyle = layer.color
    ctx.fillText(layer.text, layer.x, layer.y)
  }
  ctx.restore()
}

export function drawLayers(ctx, layers) {
  for (const layer of layers) {
    if (!layer.hidden) drawLayer(ctx, layer)
  }
}

export function drawSelection(ctx, layer) {
  if (!layer || layer.hidden) return
  ctx.save()
  ctx.strokeStyle = '#1B1A17'
  ctx.lineWidth = Math.max(2, (layer.stroke ?? 3) * 0.6)
  ctx.setLineDash([8, 6])
  if (layer.type === 'rect') {
    ctx.strokeRect(layer.x - 4, layer.y - 4, layer.w + 8, layer.h + 8)
  } else if (layer.type === 'label') {
    ctx.beginPath()
    ctx.arc(layer.x, layer.y, layer.r + 5, 0, Math.PI * 2)
    ctx.stroke()
  } else if (layer.type === 'arrow') {
    const x = Math.min(layer.x1, layer.x2) - 8
    const y = Math.min(layer.y1, layer.y2) - 8
    const w = Math.abs(layer.x2 - layer.x1) + 16
    const h = Math.abs(layer.y2 - layer.y1) + 16
    ctx.strokeRect(x, y, w, h)
  } else if (layer.type === 'text') {
    const width = Math.max(layer.size, layer.text.length * layer.size * 0.95)
    ctx.strokeRect(layer.x - 4, layer.y - layer.size - 4, width + 8, layer.size + 12)
  }
  ctx.restore()
}

/** 按原图分辨率合成：底图 + 全部图层，返回 PNG Blob。 */
export async function flattenToPng(image, layers) {
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, 0, 0)
  drawLayers(ctx, layers)
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('导出图片失败'))), 'image/png'))
}
