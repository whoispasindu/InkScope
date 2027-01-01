import type { CurveStyle, DrawnAxis, DrawnCurve, Drawing, GraphSettings } from '../engine.ts'
import { fitText } from './fitText.ts'
import { textWidth } from './measure.ts'
import { clamp, fontFamily, PT, round2 } from './units.ts'
import { canHaveLegend, curveStyle } from './curves.ts'
import { markPlaces, type MarkPlace } from './markPlaces.ts'

export interface PlotArea {
  left: number
  top: number
  width: number
  height: number
}

export interface AxisTickLabel {
  at: number
  /** Position in millimetres along the axis (x for horizontal, y for vertical). */
  pos: number
  text: string
}

export interface LegendBox {
  x: number
  y: number
  width: number
  height: number
  rowHeight: number
  /** One for each line of the legend */
  curves: DrawnCurve[]
  /** The names that are shown, shortened if they are very long */
  names: string[]
}

export interface FigureWarnings {
  /** Column names touch each other because the page is too narrow or text is too large. */
  crowded: boolean
  /** Plot area is smaller than 25 × 20 mm. */
  tooSmall: boolean
  /** Estimated number of plotted points that lie under the legend box. */
  legendCovers: number
}

export interface FigureLayout {
  page: { width: number; height: number }
  /** Text size in millimetres. */
  fontSize: number
  font: string
  fontFamily: string
  tickGap: number
  plot: PlotArea
  shown: DrawnCurve[]
  xTicks: AxisTickLabel[]
  yTicks: AxisTickLabel[]
  rightTicks: AxisTickLabel[]
  xTickY: number
  xTitlePos: { x: number; y: number }
  yTickX: number
  yTitlePos: { x: number; y: number }
  rightTickX: number
  rightTitlePos: { x: number; y: number } | null
  /** The axis titles, shortened if they are longer than the page */
  titles: { x: string; y: string; right: string }
  legend: LegendBox | null
  /** Width of one column bar in millimetres (0 for non-column graphs). */
  barWidth: number
  warnings: FigureWarnings
  x(value: number): number
  y(value: number, right?: boolean): number
  valueAtX(mm: number): number
  valueAtY(mm: number, right?: boolean): number
  nameOf(curve: DrawnCurve): string
  styleOf(curve: DrawnCurve): CurveStyle
}

/** The room between the edge of the page and the axes, in millimetres */
export interface Margins {
  left: number
  right: number
  top: number
  bottom: number
}

/** For a graph that is a panel of a page: margins that line up with the other panels, and an X axis without numbers. */
interface AsPanel {
  margins?: Margins
  hideX?: boolean
}

interface AxisScale {
  toUnit(value: number): number
  fromUnit(unit: number): number
}

const CORNERS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 0],
  [1, 1],
  [0, 1],
]

const MAX_LEGEND_SAMPLES = 2000
/** The length of a tick outside the axes, with a little room */
const OUTSIDE_TICK = 1.4
/** A legend that the user moved to its place shows its names in full. */
const WIDEST_LEGEND = 0.95
/** How wide a legend can be, as a part of the plot. A narrower one is used only if it covers less of the curves. */
const LEGEND_WIDTHS = [0.6, 0.45]
/** The room for the symbols next to the names, in millimetres */
const LEGEND_KEY = 10.5

function makeScale(axis: DrawnAxis): AxisScale {
  if (axis.log && axis.low > 0 && axis.high > axis.low) {
    const lnLow = Math.log(axis.low)
    const lnSpan = Math.log(axis.high) - lnLow
    const ratio = axis.high / axis.low
    const finiteRatio = Number.isFinite(ratio) && ratio > 0
    return {
      toUnit: (value: number) => (value > 0 ? (Math.log(value) - lnLow) / lnSpan : Number.NaN),
      fromUnit: (unit: number) => {
        if (unit === 0) return axis.low
        if (unit === 1) return axis.high
        return finiteRatio ? axis.low * ratio ** unit : Math.exp(lnLow + unit * lnSpan)
      },
    }
  }
  const span = axis.high - axis.low
  if (span === 0) {
    return {
      toUnit: () => 0.5,
      fromUnit: () => axis.low,
    }
  }
  return {
    toUnit: (value: number) => (value - axis.low) / span,
    fromUnit: (unit: number) => axis.low + unit * span,
  }
}

function widestTick(axis: DrawnAxis, fontSize: number, font: string): number {
  let max = fontSize * 0.56
  for (const tick of axis.ticks) {
    const width = textWidth(tick.text, fontSize, font)
    if (width > max) max = width
  }
  return max
}

function edgeOverhang(axis: DrawnAxis, scale: AxisScale, side: 'left' | 'right', fontSize: number, font: string): number {
  let overhang = 0
  for (const tick of axis.ticks) {
    const unit = scale.toUnit(tick.at)
    if (!Number.isFinite(unit)) continue
    if ((side === 'right' && unit >= 0.9) || (side === 'left' && unit <= 0.1)) {
      const half = textWidth(tick.text, fontSize, font) / 2
      if (half > overhang) overhang = half
    }
  }
  return overhang
}

function thinHorizontalTicks(
  axis: DrawnAxis,
  mapX: (value: number) => number,
  plot: PlotArea,
  fontSize: number,
  font: string,
  keepAll: boolean,
): { labels: AxisTickLabel[]; crowded: boolean } {
  const rightEdge = plot.left + plot.width
  const items: { at: number; pos: number; text: string; width: number }[] = []
  for (const tick of axis.ticks) {
    const pos = mapX(tick.at)
    if (!Number.isFinite(pos) || pos < plot.left - 0.1 || pos > rightEdge + 0.1) continue
    items.push({ at: tick.at, pos, text: tick.text, width: textWidth(tick.text, fontSize, font) })
  }
  items.sort((a, b) => a.pos - b.pos)
  const gap = Math.max(1, fontSize * 0.35)

  if (keepAll) {
    let crowded = false
    for (let i = 1; i < items.length; i++) {
      if (items[i - 1].pos + items[i - 1].width / 2 + gap > items[i].pos - items[i].width / 2) {
        crowded = true
        break
      }
    }
    return { labels: items.map(({ at, pos, text }) => ({ at, pos, text })), crowded }
  }

  if (items.length <= 1) {
    return { labels: items.map(({ at, pos, text }) => ({ at, pos, text })), crowded: false }
  }

  if (axis.log) {
    const kept: AxisTickLabel[] = []
    let lastRight = -Infinity
    for (const item of items) {
      if (kept.length === 0 || item.pos - item.width / 2 >= lastRight + gap) {
        kept.push({ at: item.at, pos: item.pos, text: item.text })
        lastRight = item.pos + item.width / 2
      }
    }
    return { labels: kept, crowded: false }
  }

  for (let step = 1; step <= items.length; step++) {
    let touches = false
    for (let i = step; i < items.length; i += step) {
      const prev = items[i - step]
      const curr = items[i]
      if (prev.pos + prev.width / 2 + gap > curr.pos - curr.width / 2) {
        touches = true
        break
      }
    }
    if (!touches) {
      const kept: AxisTickLabel[] = []
      for (let i = 0; i < items.length; i += step) {
        const item = items[i]
        kept.push({ at: item.at, pos: item.pos, text: item.text })
      }
      return { labels: kept, crowded: false }
    }
  }

  const first = items[0]
  return { labels: [{ at: first.at, pos: first.pos, text: first.text }], crowded: false }
}

function thinVerticalTicks(axis: DrawnAxis, mapY: (value: number) => number, plot: PlotArea, fontSize: number): AxisTickLabel[] {
  const bottomEdge = plot.top + plot.height
  const items: AxisTickLabel[] = []
  for (const tick of axis.ticks) {
    const pos = mapY(tick.at)
    if (!Number.isFinite(pos) || pos < plot.top - 0.1 || pos > bottomEdge + 0.1) continue
    items.push({ at: tick.at, pos, text: tick.text })
  }
  // Keep from the bottom upwards so the lowest tick stays when labels are thinned.
  items.sort((a, b) => b.pos - a.pos)
  if (items.length <= 1) return items

  const minGap = fontSize * 1.15
  if (axis.log) {
    const kept: AxisTickLabel[] = []
    let lastPos = Infinity
    for (const item of items) {
      if (kept.length === 0 || lastPos - item.pos >= minGap) {
        kept.push(item)
        lastPos = item.pos
      }
    }
    return kept
  }

  for (let step = 1; step <= items.length; step++) {
    let touches = false
    for (let i = step; i < items.length; i += step) {
      if (items[i - step].pos - items[i].pos < minGap) {
        touches = true
        break
      }
    }
    if (!touches) {
      const kept: AxisTickLabel[] = []
      for (let i = 0; i < items.length; i += step) kept.push(items[i])
      return kept
    }
  }

  return [items[0]]
}

function computeBarWidth(settings: GraphSettings, drawing: Drawing, plot: PlotArea, mapX: (value: number) => number, shownCount: number): number {
  if (settings.kind !== 'column') return 0
  const ticks = drawing.x_axis.ticks
  if (ticks.length >= 2) {
    const positions = ticks.map((tick) => mapX(tick.at)).filter(Number.isFinite).sort((a, b) => a - b)
    let minSpacing = plot.width / ticks.length
    for (let i = 1; i < positions.length; i++) {
      const diff = positions[i] - positions[i - 1]
      if (diff > 0 && diff < minSpacing) minSpacing = diff
    }
    return minSpacing * 0.62
  }
  return (plot.width / Math.max(1, ticks.length || shownCount)) * 0.62
}

function placeLegend(
  settings: GraphSettings,
  shown: DrawnCurve[],
  nameOf: (curve: DrawnCurve) => string,
  plot: PlotArea,
  page: { width: number; height: number },
  fontSize: number,
  mapX: (value: number) => number,
  mapY: (value: number, right?: boolean) => number,
  marked: MarkPlace[],
): { legend: LegendBox | null; legendCovers: number } {
  if (!settings.legend || !canHaveLegend(settings) || shown.length === 0) {
    return { legend: null, legendCovers: 0 }
  }

  // The two edges of a shaded area need only one line if they have the same name.
  const edges = new Map(settings.bands.map(([first, second]) => [second, first]))
  const curves = shown.filter((curve) => !shown.some((other) => other.key === edges.get(curve.key) && nameOf(other) === nameOf(curve)))
  const { font } = settings.page
  const rowHeight = fontSize * 1.5
  const height = round2(Math.min(curves.length * rowHeight + 1.2, page.height))
  const pad = 1.8
  const boxAt = (names: string[], [ax, ay]: readonly [number, number]): LegendBox => {
    const widest = names.reduce((most, name) => Math.max(most, textWidth(name, fontSize, font)), fontSize * 0.6)
    const width = round2(Math.min(LEGEND_KEY + widest, page.width))
    const freeX = plot.width - width - 2 * pad
    const freeY = plot.height - height - 2 * pad
    const x = freeX >= 0 ? plot.left + pad + ax * freeX : plot.left + ax * (plot.width - width)
    const y = freeY >= 0 ? plot.top + pad + ay * freeY : plot.top + ay * (plot.height - height)
    return { x: round2(clamp(x, 0, Math.max(0, page.width - width))), y: round2(clamp(y, 0, Math.max(0, page.height - height))), width, height, rowHeight, curves, names }
  }

  const { points, stride } = samplePoints(shown, plot, mapX, mapY)
  for (const { left, right, y } of marked) for (let x = left; x < right + 1; x++) points.push([Math.min(x, right), y], [Math.min(x, right), y - fontSize * 0.6])
  const pointsIn = (box: LegendBox, around = 0) =>
    points.filter(([x, y]) => x >= box.x - around && x <= box.x + box.width + around && y >= box.y - around && y <= box.y + box.height + around).length

  /** The names, shortened if they need more than this part of the width. */
  const namesIn = (part: number) => curves.map((curve) => fitText(nameOf(curve), Math.max(plot.width * part - LEGEND_KEY, fontSize * 4), fontSize, font))

  interface Place { box: LegendBox; under: number; near: number }
  let best: Place | null = null
  for (const part of LEGEND_WIDTHS) {
    const names = namesIn(part)
    const wider: Place | null = best
    for (const corner of CORNERS) {
      const box = boxAt(names, corner)
      const under = pointsIn(box)
      const near = pointsIn(box, 2)
      // Points that are only near decide between corners, but do not make the names shorter.
      if (!best || under < best.under || (best !== wider && under === best.under && near < best.near)) best = { box, under, near }
    }
    if (!best?.under) break
  }
  if (settings.legend_at) {
    const box = boxAt(namesIn(WIDEST_LEGEND), settings.legend_at)
    return { legend: box, legendCovers: pointsIn(box) * stride }
  }
  return { legend: best?.box ?? null, legendCovers: (best?.under ?? 0) * stride }
}

/** The places of some points of all curves, in millimetres. Each stands for `stride` points. */
function samplePoints(
  shown: DrawnCurve[],
  { left, top, width, height }: PlotArea,
  mapX: (value: number) => number,
  mapY: (value: number, right?: boolean) => number,
): { points: [number, number][]; stride: number } {
  const total = shown.reduce((sum, curve) => sum + curve.x.length, 0)
  const stride = Math.max(1, Math.ceil(total / MAX_LEGEND_SAMPLES))
  const points: [number, number][] = []
  for (const curve of shown) {
    for (let i = 0; i < curve.x.length; i += stride) {
      const x = mapX(curve.x[i])
      const y = mapY(curve.y[i], curve.right)
      if (x >= left - 0.1 && x <= left + width + 0.1 && y >= top - 0.1 && y <= top + height + 0.1) points.push([x, y])
    }
    for (const { at, half, box } of curve.groups) {
      for (const x of [at - half, at, at + half]) for (const y of [box.low, box.q1, box.median, box.q3, box.high]) points.push([mapX(x), mapY(y)])
    }
  }
  return { points, stride }
}

/** The room that the numbers and titles of a graph need. */
export function figureMargins(settings: GraphSettings, drawing: Drawing): Margins {
  const fontSize = round2(settings.page.size * PT)
  const { font } = settings.page
  const tickGap = settings.ticks === 'outside' ? OUTSIDE_TICK : 0
  const xScale = makeScale(drawing.x_axis)
  const titleRoom = (axis: DrawnAxis) => (axis.title ? fontSize * 1.3 : 0)
  const numberRoom = (axis: DrawnAxis) => 2 + titleRoom(axis) + widestTick(axis, fontSize, font) + 1.5 + tickGap
  const overhang = (side: 'left' | 'right') => (drawing.x_axis.kind === 'names' ? 0 : edgeOverhang(drawing.x_axis, xScale, side, fontSize, font))
  return {
    left: Math.max(numberRoom(drawing.y_axis), overhang('left') + 1),
    right: drawing.right_axis ? numberRoom(drawing.right_axis) : Math.max(3 + fontSize * 0.6, overhang('right') + 1),
    top: 2.5 + fontSize * 0.4,
    bottom: (drawing.x_axis.title ? 2.2 + fontSize * 2.75 : 2 + fontSize * 1.4) + tickGap + 1.2,
  }
}

/** Pure layout of a figure page in millimetres from settings and engine drawing data. */
export function layoutFigure(settings: GraphSettings, drawing: Drawing, { margins = figureMargins(settings, drawing), hideX = false }: AsPanel = {}): FigureLayout {
  const page = { width: settings.page.width, height: settings.page.height }
  const fontSize = round2(settings.page.size * PT)
  const font = settings.page.font
  const resolvedFont = fontFamily(font)
  const tickGap = settings.ticks === 'outside' ? OUTSIDE_TICK : 0

  const styleOf = (curve: DrawnCurve): CurveStyle => curveStyle(settings, curve)
  const nameOf = (curve: DrawnCurve): string => styleOf(curve).name || curve.name
  const shown = drawing.curves.filter((curve) => styleOf(curve).show)

  const xScale = makeScale(drawing.x_axis)
  const yScale = makeScale(drawing.y_axis)
  const rightScale = drawing.right_axis ? makeScale(drawing.right_axis) : null

  let { left: leftMargin, right: rightMargin, top: topMargin, bottom: bottomMargin } = margins
  // Shrink margins proportionally on very small pages with large text so the plot stays positive and on the page.
  const minPlotW = Math.min(8, page.width * 0.25)
  const minPlotH = Math.min(6, page.height * 0.25)
  if (leftMargin + rightMargin > page.width - minPlotW) {
    const scale = (page.width - minPlotW) / (leftMargin + rightMargin)
    leftMargin *= scale
    rightMargin *= scale
  }
  if (topMargin + bottomMargin > page.height - minPlotH) {
    const scale = (page.height - minPlotH) / (topMargin + bottomMargin)
    topMargin *= scale
    bottomMargin *= scale
  }

  const left = round2(clamp(leftMargin, 0, page.width - 0.5))
  const top = round2(clamp(topMargin, 0, page.height - 0.5))
  const plotWidth = round2(clamp(page.width - left - round2(rightMargin), 0.5, page.width - left))
  const plotHeight = round2(clamp(page.height - top - round2(bottomMargin), 0.5, page.height - top))
  const plot: PlotArea = { left, top, width: plotWidth, height: plotHeight }

  const mapX = (value: number): number => plot.left + xScale.toUnit(value) * plot.width
  const mapY = (value: number, right = false): number => {
    const scale = right && rightScale ? rightScale : yScale
    return plot.top + (1 - scale.toUnit(value)) * plot.height
  }
  const valueAtX = (mm: number): number => xScale.fromUnit((mm - plot.left) / plot.width)
  const valueAtY = (mm: number, right = false): number => {
    const scale = right && rightScale ? rightScale : yScale
    return scale.fromUnit(1 - (mm - plot.top) / plot.height)
  }

  const keepAllX = drawing.x_axis.kind === 'names'
  const { labels, crowded } = thinHorizontalTicks(drawing.x_axis, mapX, plot, fontSize, font, keepAllX)
  const yTicks = thinVerticalTicks(drawing.y_axis, (v) => mapY(v, false), plot, fontSize)
  const rightTicks = drawing.right_axis
    ? thinVerticalTicks(drawing.right_axis, (v) => mapY(v, true), plot, fontSize)
    : []

  const base = plot.top + plot.height
  const rightEdge = plot.left + plot.width
  const xTickY = round2(clamp(base + 1.2 + tickGap + fontSize, 0, page.height))
  const xTitlePos = {
    x: round2(plot.left + plot.width / 2),
    y: round2(clamp(page.height - 2 - fontSize * 0.25, 0, page.height)),
  }
  const yTickX = round2(clamp(plot.left - 1.3 - tickGap, 0, page.width))
  const yTitlePos = {
    x: round2(clamp(2 + fontSize * 0.85, 0, page.width)),
    y: round2(plot.top + plot.height / 2),
  }
  const rightTickX = round2(clamp(rightEdge + 1.3 + tickGap, 0, page.width))
  const rightTitlePos = drawing.right_axis
    ? {
        x: round2(clamp(page.width - 2 - fontSize * 0.85, 0, page.width)),
        y: round2(plot.top + plot.height / 2),
      }
    : null

  const barWidth = computeBarWidth(settings, drawing, plot, mapX, shown.length)
  const { legend, legendCovers } = placeLegend(settings, shown, nameOf, plot, page, fontSize, mapX, mapY, markPlaces(drawing, { plot, fontSize, x: mapX, y: mapY }))

  return {
    page,
    fontSize,
    font,
    fontFamily: resolvedFont,
    tickGap,
    plot,
    shown,
    xTicks: hideX ? [] : labels,
    yTicks,
    rightTicks,
    xTickY,
    xTitlePos,
    yTickX,
    yTitlePos,
    rightTickX,
    rightTitlePos,
    titles: {
      x: hideX ? '' : fitText(drawing.x_axis.title, 2 * Math.min(xTitlePos.x, page.width - xTitlePos.x) - 2, fontSize, font),
      y: fitText(drawing.y_axis.title, 2 * Math.min(yTitlePos.y, page.height - yTitlePos.y) - 2, fontSize, font),
      right: fitText(drawing.right_axis?.title ?? '', 2 * Math.min(yTitlePos.y, page.height - yTitlePos.y) - 2, fontSize, font),
    },
    legend,
    barWidth,
    warnings: {
      crowded: crowded && !hideX,
      tooSmall: plot.width < 25 || plot.height < 20,
      legendCovers,
    },
    x: mapX,
    y: mapY,
    valueAtX,
    valueAtY,
    nameOf,
    styleOf,
  }
}
