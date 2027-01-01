import type { DrawnCurve, Drawing, GraphSettings } from '../engine.ts'
import type { FigureLayout } from './figureLayout.ts'
import { EXCLUDED_COLOR, EXCLUDED_CROSS, SYMBOL_VERTICES } from './symbols.ts'
import { traceArea, traceCurve } from './traceCurve.ts'
import { clamp, DASH_MM, INK, PT } from './units.ts'
import { hasLine, hasSymbol, isSpread, isXY } from './curves.ts'
import { drawGroupLines, LIGHT, traceOutline } from './paintGroups.ts'

const SYMBOL_CHUNK = 2000
const HISTOGRAM_GAP_MM = 0.12

function safeY(value: number, right: boolean, drawing: Drawing, layout: FigureLayout): number {
  const axis = right && drawing.right_axis ? drawing.right_axis : drawing.y_axis
  if (axis.log && value <= 0) return layout.plot.top + layout.plot.height + 5
  return layout.y(value, right)
}

function collectValidPoints(curve: Pick<DrawnCurve, 'x' | 'y' | 'right'>, layout: FigureLayout): { xs: number[]; ys: number[] } {
  const count = Math.min(curve.x.length, curve.y.length)
  const xs: number[] = []
  const ys: number[] = []
  for (let i = 0; i < count; i++) {
    const px = layout.x(curve.x[i])
    const py = layout.y(curve.y[i], curve.right)
    if (Number.isFinite(px) && Number.isFinite(py)) {
      xs.push(px)
      ys.push(py)
    }
  }
  return { xs, ys }
}

function drawBetweenBands(
  ctx: CanvasRenderingContext2D,
  settings: GraphSettings,
  layout: FigureLayout,
): void {
  if (settings.bands.length === 0) return
  const byKey = new Map<string, DrawnCurve>()
  for (const curve of layout.shown) byKey.set(curve.key, curve)

  ctx.save()
  ctx.globalAlpha = 0.18
  for (const [firstKey, secondKey] of settings.bands) {
    const first = byKey.get(firstKey)
    const second = byKey.get(secondKey)
    if (!first || !second) continue
    const a = collectValidPoints(first, layout)
    const b = collectValidPoints(second, layout)
    ctx.fillStyle = layout.styleOf(first).color
    ctx.beginPath()
    traceArea(ctx, a, b, settings.connect)
    ctx.fill()
  }
  ctx.restore()
}

function drawErrorBands(
  ctx: CanvasRenderingContext2D,
  settings: GraphSettings,
  drawing: Drawing,
  layout: FigureLayout,
): void {
  if (!isXY(settings.kind) || settings.errors.show === 'none' || !settings.errors.band) return

  ctx.save()
  ctx.globalAlpha = 0.22
  for (const curve of layout.shown) {
    const errors = curve.error
    if (!errors) continue
    ctx.fillStyle = layout.styleOf(curve).color
    ctx.beginPath()
    const above = { xs: [] as number[], ys: [] as number[] }
    const below = { xs: [] as number[], ys: [] as number[] }
    for (let i = 0; i <= errors.length; i++) {
      const error = i < errors.length ? errors[i] : null
      const x = error === null ? Number.NaN : layout.x(curve.x[i])
      if (error !== null && Number.isFinite(x) && Number.isFinite(layout.y(curve.y[i], curve.right))) {
        above.xs.push(x)
        above.ys.push(safeY(curve.y[i] + error, curve.right, drawing, layout))
        below.xs.push(x)
        below.ys.push(safeY(curve.y[i] - error, curve.right, drawing, layout))
      } else if (above.xs.length) {
        // A point without an error leaves a gap in the band.
        traceArea(ctx, above, below, settings.connect)
        for (const list of [above.xs, above.ys, below.xs, below.ys]) list.length = 0
      }
    }
    ctx.fill()
  }
  ctx.restore()
}

function traceColumns(ctx: CanvasRenderingContext2D, curve: DrawnCurve, layout: FigureLayout): void {
  const half = layout.barWidth / 2
  const bottom = layout.plot.top + layout.plot.height
  const baseY = clamp(layout.y(0, curve.right), layout.plot.top, bottom)
  const count = Math.min(curve.x.length, curve.y.length)
  for (let i = 0; i < count; i++) {
    const cx = layout.x(curve.x[i])
    const topY = layout.y(curve.y[i], curve.right)
    if (!Number.isFinite(cx) || !Number.isFinite(topY)) continue
    ctx.rect(cx - half, Math.min(topY, baseY), layout.barWidth, Math.abs(baseY - topY))
  }
}

function traceHistogram(ctx: CanvasRenderingContext2D, drawing: Drawing, layout: FigureLayout): void {
  const bars = drawing.bars
  if (!bars) return
  const bottom = layout.plot.top + layout.plot.height
  const baseY = clamp(layout.y(0, false), layout.plot.top, bottom)
  for (let i = 0; i < bars.counts.length; i++) {
    const count = bars.counts[i]
    if (count <= 0) continue
    const x0 = layout.x(bars.start + i * bars.width)
    const x1 = layout.x(bars.start + (i + 1) * bars.width)
    const topY = layout.y(count, false)
    if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(topY)) continue
    const rawWidth = x1 - x0
    const gap = Math.min(HISTOGRAM_GAP_MM, Math.max(0, rawWidth * 0.2))
    const width = Math.max(0.05, rawWidth - 2 * gap)
    ctx.rect(x0 + gap, Math.min(topY, baseY), width, Math.abs(baseY - topY))
  }
}

function drawErrorBars(
  ctx: CanvasRenderingContext2D,
  settings: GraphSettings,
  drawing: Drawing,
  layout: FigureLayout,
): void {
  if (settings.errors.show === 'none') return
  const xy = isXY(settings.kind)
  if (xy && settings.errors.band) return

  const halfCap = settings.errors.cap / 2
  ctx.save()
  ctx.lineWidth = settings.errors.width * PT
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  ctx.setLineDash([])

  for (const curve of layout.shown) {
    const errors = curve.error
    if (!errors) continue
    const count = Math.min(curve.x.length, curve.y.length, errors.length)
    ctx.strokeStyle = xy ? layout.styleOf(curve).color : INK
    ctx.beginPath()

    for (let i = 0; i < count; i++) {
      const err = errors[i]
      if (err === null || !(err > 0)) continue
      const px = layout.x(curve.x[i])
      const py = layout.y(curve.y[i], curve.right)
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue
      const highY = safeY(curve.y[i] + err, curve.right, drawing, layout)
      const lowY = safeY(curve.y[i] - err, curve.right, drawing, layout)
      ctx.moveTo(px, highY)
      ctx.lineTo(px, lowY)
      if (halfCap > 0) {
        ctx.moveTo(px - halfCap, highY)
        ctx.lineTo(px + halfCap, highY)
        ctx.moveTo(px - halfCap, lowY)
        ctx.lineTo(px + halfCap, lowY)
      }
    }
    ctx.stroke()
  }
  ctx.restore()
}

function drawSymbols(ctx: CanvasRenderingContext2D, layout: FigureLayout): void {
  const minX = layout.plot.left - 0.05
  const maxX = layout.plot.left + layout.plot.width + 0.05
  const minY = layout.plot.top - 0.05
  const maxY = layout.plot.top + layout.plot.height + 0.05

  ctx.save()
  ctx.lineJoin = 'round'
  ctx.setLineDash([])

  for (const curve of layout.shown) {
    const style = layout.styleOf(curve)
    const r = (style.size * PT) / 2
    const xs = curve.x
    const ys = curve.y
    const count = Math.min(xs.length, ys.length)
    if (count === 0) continue

    ctx.fillStyle = style.hollow ? '#ffffff' : style.color
    ctx.strokeStyle = style.color
    ctx.lineWidth = Math.max(0.2, r * 0.28)

    if (style.shape === 'circle') {
      let pending = 0
      ctx.beginPath()
      for (let i = 0; i < count; i++) {
        const px = layout.x(xs[i])
        const py = layout.y(ys[i], curve.right)
        if (!(px >= minX && px <= maxX && py >= minY && py <= maxY)) continue
        ctx.moveTo(px + r, py)
        ctx.arc(px, py, r, 0, Math.PI * 2)
        pending++
        if (pending >= SYMBOL_CHUNK) {
          ctx.fill()
          ctx.stroke()
          ctx.beginPath()
          pending = 0
        }
      }
      if (pending > 0) {
        ctx.fill()
        ctx.stroke()
      }
      continue
    }

    const corners = SYMBOL_VERTICES[style.shape]
    const scaled = corners.map(([ox, oy]) => [ox * r, oy * r] as const)
    const cornerCount = scaled.length
    let pending = 0
    ctx.beginPath()
    for (let i = 0; i < count; i++) {
      const px = layout.x(xs[i])
      const py = layout.y(ys[i], curve.right)
      if (!(px >= minX && px <= maxX && py >= minY && py <= maxY)) continue
      ctx.moveTo(px + scaled[0][0], py + scaled[0][1])
      for (let k = 1; k < cornerCount; k++) {
        ctx.lineTo(px + scaled[k][0], py + scaled[k][1])
      }
      ctx.closePath()
      pending++
      if (pending >= SYMBOL_CHUNK) {
        ctx.fill()
        ctx.stroke()
        ctx.beginPath()
        pending = 0
      }
    }
    if (pending > 0) {
      ctx.fill()
      ctx.stroke()
    }
  }
  ctx.restore()
}

/** The lines and curves of saved analyses */
function drawFittedLines(ctx: CanvasRenderingContext2D, drawing: Drawing, layout: FigureLayout): void {
  for (const line of drawing.fits) {
    const curve = layout.shown.find((item) => item.key === line.curve)
    if (!curve || !line.x.length) continue
    const style = layout.styleOf(curve)
    ctx.strokeStyle = line.colors.find((color) => color !== style.color) ?? style.color
    ctx.lineWidth = style.width * PT
    ctx.lineJoin = 'round'
    ctx.lineCap = 'butt'
    ctx.setLineDash([...DASH_MM[line.dash]])
    ctx.beginPath()
    const points = collectValidPoints({ x: line.x, y: line.y, right: curve.right }, layout)
    traceCurve(ctx, points.xs, points.ys, 'straight')
    ctx.stroke()
  }
}

/** Excluded points, as open gray circles with a cross */
function drawExcluded(ctx: CanvasRenderingContext2D, layout: FigureLayout): void {
  const { left, top, width, height } = layout.plot
  ctx.save()
  ctx.setLineDash([])
  ctx.lineCap = 'butt'
  ctx.strokeStyle = EXCLUDED_COLOR
  ctx.fillStyle = '#ffffff'
  for (const curve of layout.shown) {
    const r = (layout.styleOf(curve).size * PT) / 2
    const arm = r * EXCLUDED_CROSS
    ctx.lineWidth = Math.max(0.2, r * 0.28)
    const places = curve.excluded.map((point) => [layout.x(point.x), layout.y(point.y, curve.right)]).filter(([x, y]) => x >= left && x <= left + width && y >= top && y <= top + height)
    ctx.beginPath()
    for (const [x, y] of places) {
      ctx.moveTo(x + r, y)
      ctx.arc(x, y, r, 0, Math.PI * 2)
    }
    ctx.fill()
    for (const [x, y] of places) {
      ctx.moveTo(x - arm, y - arm)
      ctx.lineTo(x + arm, y + arm)
      ctx.moveTo(x - arm, y + arm)
      ctx.lineTo(x + arm, y - arm)
    }
    ctx.stroke()
  }
  ctx.restore()
}

/** Paints bands, bars, lines, error bars and symbols onto a canvas scaled in millimetres. */
export function paintCurves(
  ctx: CanvasRenderingContext2D,
  settings: GraphSettings,
  drawing: Drawing,
  layout: FigureLayout,
  selectedKey?: string | null,
): void {
  const selected = selectedKey ? layout.shown.find((curve) => curve.key === selectedKey) : undefined
  const drawLines = hasLine(settings.kind)

  ctx.save()
  ctx.beginPath()
  ctx.rect(layout.plot.left, layout.plot.top, layout.plot.width, layout.plot.height)
  ctx.clip()

  if (selected) {
    const style = layout.styleOf(selected)
    ctx.save()
    ctx.strokeStyle = style.color
    ctx.globalAlpha = 0.2
    ctx.lineWidth = style.width * PT + 1.7
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.setLineDash([])
    if (drawLines) {
      const pts = collectValidPoints(selected, layout)
      if (pts.xs.length > 0) {
        ctx.beginPath()
        traceCurve(ctx, pts.xs, pts.ys, settings.connect)
        ctx.stroke()
      }
    } else if (isSpread(settings.kind)) {
      ctx.beginPath()
      for (const group of selected.groups) traceOutline(ctx, group, layout)
      ctx.stroke()
    } else if (settings.kind === 'column') {
      ctx.beginPath()
      traceColumns(ctx, selected, layout)
      ctx.stroke()
    } else if (settings.kind === 'histogram' && drawing.bars) {
      ctx.beginPath()
      traceHistogram(ctx, drawing, layout)
      ctx.stroke()
    }
    ctx.restore()
  }

  drawBetweenBands(ctx, settings, layout)
  drawErrorBands(ctx, settings, drawing, layout)

  if (isSpread(settings.kind)) {
    ctx.globalAlpha = LIGHT
    for (const curve of layout.shown) {
      ctx.fillStyle = layout.styleOf(curve).color
      ctx.beginPath()
      for (const group of curve.groups) traceOutline(ctx, group, layout)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  } else if (settings.kind === 'column') {
    for (const curve of layout.shown) {
      ctx.fillStyle = layout.styleOf(curve).color
      ctx.beginPath()
      traceColumns(ctx, curve, layout)
      ctx.fill()
    }
  } else if (settings.kind === 'histogram' && drawing.bars && layout.shown.length > 0) {
    ctx.fillStyle = layout.styleOf(layout.shown[0]).color
    ctx.beginPath()
    traceHistogram(ctx, drawing, layout)
    ctx.fill()
  } else if (drawLines) {
    ctx.save()
    ctx.lineJoin = 'round'
    ctx.lineCap = 'butt'
    for (const curve of layout.shown) {
      const style = layout.styleOf(curve)
      const pts = collectValidPoints(curve, layout)
      if (pts.xs.length === 0) continue
      ctx.strokeStyle = style.color
      ctx.lineWidth = style.width * PT
      ctx.setLineDash([...DASH_MM[style.dash]])
      ctx.beginPath()
      traceCurve(ctx, pts.xs, pts.ys, settings.connect)
      ctx.stroke()
    }
    ctx.restore()
  }

  drawErrorBars(ctx, settings, drawing, layout)
  ctx.restore()

  if (hasSymbol(settings.kind) || isSpread(settings.kind)) drawSymbols(ctx, layout)
  if (isSpread(settings.kind)) drawGroupLines(ctx, settings, layout)
  if (drawing.fits.length) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(layout.plot.left, layout.plot.top, layout.plot.width, layout.plot.height)
    ctx.clip()
    drawFittedLines(ctx, drawing, layout)
    ctx.restore()
  }
  drawExcluded(ctx, layout)
}
