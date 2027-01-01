import type { Drawing, DrawnCurve, GraphSettings } from '../engine.ts'
import type { FigureLayout } from './figureLayout.ts'
import { textWidth } from './measure.ts'
import { plainText } from './richText.ts'
import { clamp } from './units.ts'
import { isSpread } from './curves.ts'
import { pairMarks } from './figureMarks.ts'

export interface PointMm {
  x: number
  y: number
}

export interface PointHit {
  curve: number
  point: number
  /** True for an excluded point. `point` is then its place in `excluded` of the curve. */
  excluded?: boolean
  /** True for a whole box or violin. `point` is then its place in `groups` of the curve. */
  group?: boolean
}

export type FigurePart = 'legend' | 'marks' | { note: number } | 'x_axis' | 'y_axis' | 'right_axis' | 'plot' | 'page'

/** Finds the closest plotted point, column or histogram bar to `at` (in mm) within `reach` (in mm). */
export function nearestPoint(
  settings: GraphSettings,
  drawing: Drawing,
  layout: FigureLayout,
  at: PointMm,
  reach: number,
  preferKey?: string | null,
): PointHit | null {
  const { left, top, width, height } = layout.plot
  const right = left + width
  const bottom = top + height

  if (settings.kind === 'column') {
    const halfBar = layout.barWidth / 2
    for (let c = 0; c < drawing.curves.length; c++) {
      const curve = drawing.curves[c]
      if (!layout.styleOf(curve).show) continue
      const baseY = clamp(layout.y(0, curve.right), top, bottom)
      const count = Math.min(curve.x.length, curve.y.length)
      for (let i = 0; i < count; i++) {
        const barX = layout.x(curve.x[i])
        const topY = layout.y(curve.y[i], curve.right)
        const yMin = Math.min(topY, baseY)
        const yMax = Math.max(topY, baseY)
        if (Math.abs(at.x - barX) <= halfBar && at.y >= yMin && at.y <= yMax) {
          return { curve: c, point: i }
        }
      }
    }
    return null
  }

  if (settings.kind === 'histogram') {
    const bars = drawing.bars
    if (!bars || bars.width <= 0) return null
    if (at.x < left || at.x > right || at.y < top || at.y > bottom) return null
    const curveIndex = drawing.curves.findIndex((curve) => layout.styleOf(curve).show)
    if (curveIndex < 0) return null
    const barIndex = Math.floor((layout.valueAtX(at.x) - bars.start) / bars.width)
    if (barIndex < 0 || barIndex >= bars.counts.length) return null
    return { curve: curveIndex, point: barIndex }
  }

  if (reach > 9 && (at.x < left || at.x > right || at.y < top || at.y > bottom)) return null

  const inside = (px: number, py: number) => px >= left - 0.1 && px <= right + 0.1 && py >= top - 0.1 && py <= bottom + 0.1
  let bestCurve = -1
  let bestPoint = -1
  let bestExcluded = false
  let best = reach
  drawing.curves.forEach((curve, c) => {
    if (!layout.styleOf(curve).show) return
    // Where curves cross, the selected one wins.
    const bonus = curve.key === preferKey ? 0.15 : 0
    const look = (x: number, y: number, i: number, excluded: boolean) => {
      const px = layout.x(x)
      if (Math.abs(px - at.x) > best + bonus) return
      const py = layout.y(y, curve.right)
      if (!inside(px, py)) return
      const distance = Math.hypot(px - at.x, py - at.y) - bonus
      if (distance < best) {
        best = distance
        bestCurve = c
        bestPoint = i
        bestExcluded = excluded
      }
    }
    for (let i = 0; i < curve.x.length; i++) look(curve.x[i], curve.y[i], i, false)
    curve.excluded.forEach((point, i) => look(point.x, point.y, i, true))
  })

  if (bestCurve < 0) return isSpread(settings.kind) ? groupAt(drawing, layout, at) : null
  return bestExcluded ? { curve: bestCurve, point: bestPoint, excluded: true } : { curve: bestCurve, point: bestPoint }
}

/** The box, the violin or the values under the mouse */
function groupAt(drawing: Drawing, layout: FigureLayout, at: PointMm): PointHit | null {
  for (const [place, curve] of drawing.curves.entries()) {
    if (!layout.styleOf(curve).show) continue
    const point = curve.groups.findIndex(({ at: middle, half, box, violin }) => {
      const ends = violin ? [violin.y[0], violin.y[violin.y.length - 1]] : [box.low, box.high]
      return Math.abs(layout.valueAtX(at.x) - middle) <= half && at.y <= layout.y(ends[0]) + 1 && at.y >= layout.y(ends[1]) - 1
    })
    if (point >= 0) return { curve: place, point, group: true }
  }
  return null
}

/** Which part of the figure page lies under `at` (in mm). */
export function partAt(settings: GraphSettings, drawing: Drawing, layout: FigureLayout, at: PointMm): FigurePart {
  for (let i = settings.notes.length - 1; i >= 0; i--) {
    const note = settings.notes[i]
    const width = Math.max(layout.fontSize * 0.6, textWidth(plainText(note.text), layout.fontSize, settings.page.font))
    if (at.x >= note.x - 1 && at.x <= note.x + width + 1 && at.y >= note.y - layout.fontSize && at.y <= note.y + 1.2) {
      return { note: i }
    }
  }

  if (layout.legend) {
    const leg = layout.legend
    if (at.x >= leg.x && at.x <= leg.x + leg.width && at.y >= leg.y && at.y <= leg.y + leg.height) {
      return 'legend'
    }
  }

  const { left, top, width, height } = layout.plot
  const right = left + width
  const bottom = top + height
  const marked = pairMarks(settings, drawing, layout).some(({ ends: [, [x1, y, x2]] }) => at.x >= x1 - 1 && at.x <= x2 + 1 && at.y >= y - layout.fontSize && at.y <= y + 1.3)
  if (marked) return 'marks'
  if (at.x >= left && at.x <= right && at.y >= top && at.y <= bottom) {
    return 'plot'
  }

  const edgePad = layout.fontSize * 0.5
  if (at.x >= 0 && at.x < left && at.y >= top - edgePad && at.y <= bottom + edgePad) {
    return 'y_axis'
  }
  if (
    layout.rightTitlePos !== null &&
    at.x > right &&
    at.x <= layout.page.width &&
    at.y >= top - edgePad &&
    at.y <= bottom + edgePad
  ) {
    return 'right_axis'
  }
  if (at.y > bottom && at.y <= layout.page.height && at.x >= left - edgePad && at.x <= right + edgePad) {
    return 'x_axis'
  }
  return 'page'
}

/** The values of a point, or null if the curve has no such point any more. */
export function pointValues(curve: DrawnCurve, hit: PointHit): PointMm | null {
  if (hit.excluded) return curve.excluded[hit.point] ?? null
  if (hit.group) {
    const group = curve.groups[hit.point]
    return group ? { x: group.at, y: group.box.median } : null
  }
  return hit.point >= 0 && hit.point < curve.x.length ? { x: curve.x[hit.point], y: curve.y[hit.point] } : null
}

/** Position in millimetres on the page of a hit returned by `nearestPoint`. */
export function pointPlace(
  settings: GraphSettings,
  drawing: Drawing,
  layout: FigureLayout,
  hit: PointHit,
): PointMm | null {
  const curve = drawing.curves[hit.curve]
  if (!curve) return null

  if (settings.kind === 'histogram') {
    const bars = drawing.bars
    if (!bars || hit.point < 0 || hit.point >= bars.counts.length) return null
    const px = layout.x(bars.start + (hit.point + 0.5) * bars.width)
    const py = layout.y(bars.counts[hit.point], false)
    return Number.isFinite(px) && Number.isFinite(py) ? { x: px, y: py } : null
  }

  const place = pointValues(curve, hit)
  if (!place) return null
  const px = layout.x(place.x)
  const py = layout.y(place.y, curve.right)
  return Number.isFinite(px) && Number.isFinite(py) ? { x: px, y: py } : null
}
