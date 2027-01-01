import { resultNumber } from '../analysisText.ts'
import { pText } from '../compareWords.ts'
import { markPlaces } from './markPlaces.ts'
import type { Drawing, GraphSettings } from '../engine.ts'
import type { FigureLayout, PlotArea } from './figureLayout.ts'
import { textWidth } from './measure.ts'
import { richText } from './richText.ts'
import { clamp, GRID, INK, round2 } from './units.ts'

const MAJOR_TICK_MM = 1.3
const MINOR_TICK_RATIO = 0.55
/** Where the name of a peak can go, in lines away from the peak. Below zero it stands over the curve. */
const NAME_STEPS = [0, 1, 2, 3, -1, -2, -3]

export type Ends = [x1: number, y1: number, x2: number, y2: number]

export interface MarkLines {
  color: string
  width: number
  ends: Ends[]
}

export interface MarkText {
  x: number
  y: number
  text: string
  size: number
  align: 'left' | 'middle' | 'right'
  turn: 'none' | 'up' | 'down'
  bold: boolean
  color: string
}

/** Where every line and every text of one graph stands, in millimetres. The curves are not in it. */
export interface PanelMarks {
  plot: PlotArea
  bar_width: number
  grid: MarkLines
  frame: MarkLines
  /** The lines between two groups below the stars of a test */
  marks: MarkLines
  legend: { box: PlotArea; keys: { curve: string; left: number; right: number; y: number }[]; texts: MarkText[] } | null
  texts: MarkText[]
}

interface Placed {
  x: number
  y: number
  size: number
  font: string
  align?: MarkText['align']
  turn?: MarkText['turn']
  bold?: boolean
}

export const plainMark = (text: string, { x, y, size, align = 'left', turn = 'none', bold = false }: Placed): MarkText => ({
  x: round2(x), y: round2(y), text, size, align, turn, bold, color: INK,
})

/** A text with raised and lowered parts becomes one mark for each part. */
export function richMarks(text: string, place: Placed): MarkText[] {
  const { x, y, size, font, align = 'left', turn = 'none' } = place
  const pieces = richText(text)
  if (pieces.length <= 1 && !pieces[0]?.shift) return pieces.map((piece) => plainMark(piece.text, place))
  const parts = pieces.map((piece) => {
    const own = piece.shift === 0 ? size : round2(size * 0.72)
    return { text: piece.text, size: own, down: [0.2, 0, -0.36][piece.shift + 1] * size, width: textWidth(piece.text, own, font) }
  })
  const whole = parts.reduce((sum, part) => sum + part.width, 0)
  let along = align === 'middle' ? -whole / 2 : align === 'right' ? -whole : 0
  return parts.map((part) => {
    const [dx, dy] = turn === 'up' ? [part.down, -along] : turn === 'down' ? [-part.down, along] : [along, part.down]
    along += part.width
    return plainMark(part.text, { ...place, align: 'left', x: x + dx, y: y + dy, size: part.size })
  })
}

function gridEnds(settings: GraphSettings, drawing: Drawing, layout: FigureLayout): Ends[] {
  if (!settings.grid) return []
  const { left, top, width, height } = layout.plot
  const right = left + width
  const bottom = top + height
  const across = drawing.y_axis.ticks.map((tick) => layout.y(tick.at)).filter((y) => y > top + 0.1 && y < bottom - 0.1)
  const down = drawing.x_axis.kind === 'names' ? [] : drawing.x_axis.ticks.map((tick) => layout.x(tick.at)).filter((x) => x > left + 0.1 && x < right - 0.1)
  return [...across.map((y): Ends => [left, y, right, y]), ...down.map((x): Ends => [x, top, x, bottom])]
}

/** The axis lines with their ticks. With a frame, ticks that point inwards are on the opposite side too. */
function frameEnds(settings: GraphSettings, drawing: Drawing, layout: FigureLayout): Ends[] {
  const { left, top, width, height } = layout.plot
  const right = left + width
  const bottom = top + height
  const { x_axis, y_axis, right_axis } = drawing
  const ends: Ends[] = [[left, top, left, bottom], [left, bottom, right, bottom]]
  if (settings.frame || right_axis) ends.push([right, bottom, right, top])
  if (settings.frame) ends.push([right, top, left, top])

  const long = settings.ticks === 'outside' ? -MAJOR_TICK_MM : MAJOR_TICK_MM
  const both = settings.frame && long > 0
  const ticksOf = (axis: Drawing['x_axis']): [number, number][] => [
    ...axis.ticks.map((tick): [number, number] => [tick.at, long]),
    ...(settings.small_ticks ? axis.small_ticks : []).map((at): [number, number] => [at, long * MINOR_TICK_RATIO]),
  ]
  const between = (at: number, low: number, high: number) => at >= low - 0.1 && at <= high + 0.1

  for (const [at, length] of ticksOf(y_axis)) {
    const y = layout.y(at)
    if (!between(y, top, bottom)) continue
    ends.push([left, y, left + length, y])
    if (both && !right_axis) ends.push([right, y, right - length, y])
  }
  for (const [at, length] of right_axis ? ticksOf(right_axis) : []) {
    const y = layout.y(at, true)
    if (between(y, top, bottom)) ends.push([right, y, right - length, y])
  }
  for (const [at, length] of x_axis.kind === 'names' ? [] : ticksOf(x_axis)) {
    const x = layout.x(at)
    if (!between(x, left, right)) continue
    ends.push([x, bottom, x, bottom - length])
    if (both) ends.push([x, top, x, top + length])
  }
  return ends
}

function legendMarks(layout: FigureLayout): PanelMarks['legend'] {
  const { legend, fontSize, font } = layout
  if (!legend) return null
  const rows = legend.curves.map((curve, index) => ({ curve: curve.key, name: legend.names[index], y: round2(legend.y + 0.6 + (index + 0.5) * legend.rowHeight) }))
  return {
    box: { left: legend.x, top: legend.y, width: legend.width, height: legend.height },
    keys: rows.map(({ curve, y }) => ({ curve, left: round2(legend.x + 1), right: round2(legend.x + 8), y })),
    texts: rows.map(({ name, y }) => plainMark(name, { x: legend.x + 9.5, y: y + fontSize * 0.35, size: fontSize, font })),
  }
}

/** The position of each peak, beside its top. A higher peak has its place first. A name that has no room is left out. */
function peakNames(drawing: Drawing, layout: FigureLayout): MarkText[] {
  const { fontSize: size, font, plot } = layout
  const taken: { x: number; y: number; half: number }[] = []
  const names = drawing.fits.flatMap(({ curve: key, labels }) => {
    const curve = layout.shown.find((item) => item.key === key)
    return curve ? labels.map((label) => ({ ...label, at: [layout.x(label.x), layout.y(label.y, curve.right)] })) : []
  })
  return names
    .filter(({ at: [x, y] }) => x >= plot.left && x <= plot.left + plot.width && y >= plot.top && y <= plot.top + plot.height)
    .toSorted((a, b) => (a.below ? b.at[1] - a.at[1] : a.at[1] - b.at[1]))
    .flatMap(({ at: [x, top], value, below }) => {
      const text = resultNumber(value)
      const half = textWidth(text, size, font) / 2
      const [first, last] = [plot.top + size, plot.top + plot.height - size * 0.3]
      const beside = below ? top + size * 1.2 : top - size * 0.45
      const isFree = (y: number) => !taken.some((other) => Math.abs(other.x - x) < other.half + half + size * 0.2 && Math.abs(other.y - y) < size)
      const y = NAME_STEPS.map((step) => clamp(beside + (below ? step : -step) * size, first, last)).find(isFree)
      if (y === undefined) return []
      taken.push({ x, y, half })
      return [plainMark(text, { x, y, size, font, align: 'middle' })]
    })
}

interface PairMark {
  ends: Ends[]
  text: MarkText
}

/** A line between two groups with stars or p above it, for each pair that has a mark */
export function pairMarks(settings: GraphSettings, drawing: Drawing, layout: FigureLayout): PairMark[] {
  const { fontSize: size, font } = layout
  return markPlaces(drawing, layout).map(({ left, right, y, pair: { mark, p } }) => {
    const stars = settings.marks.text === 'stars' && mark.startsWith('*') // Stars stand high in their line already.
    const text = plainMark(settings.marks.text === 'stars' ? mark : pText(p), { x: (left + right) / 2, y: y + size * (stars ? 0.12 : -0.28), size, font, align: 'middle' })
    return { ends: [[left, y + 1.3, left, y], [left, y, right, y], [right, y, right, y + 1.3]], text }
  })
}

/** Used by the screen and by the final figure, so both show the same lines and texts in the same places. */
export function figureMarks(settings: GraphSettings, drawing: Drawing, layout: FigureLayout): PanelMarks {
  const { fontSize: size, font, titles } = layout
  const lower = size * 0.35
  const rounded = (ends: Ends[]) => ends.map((line) => line.map(round2) as Ends)
  const named = drawing.x_axis.kind === 'names'
  const pairs = pairMarks(settings, drawing, layout)
  return {
    plot: layout.plot,
    bar_width: layout.barWidth,
    grid: { color: GRID, width: 0.18, ends: rounded(gridEnds(settings, drawing, layout)) },
    frame: { color: INK, width: 0.26, ends: rounded(frameEnds(settings, drawing, layout)) },
    marks: { color: INK, width: 0.25, ends: rounded(pairs.flatMap(({ ends }) => ends)) },
    legend: legendMarks(layout),
    texts: [
      ...layout.xTicks.flatMap((tick) => {
        const place: Placed = { x: tick.pos, y: layout.xTickY, size, font, align: 'middle' }
        return named ? [plainMark(tick.text, place)] : richMarks(tick.text, place)
      }),
      ...layout.yTicks.flatMap((tick) => richMarks(tick.text, { x: layout.yTickX, y: tick.pos + lower, size, font, align: 'right' })),
      ...layout.rightTicks.flatMap((tick) => richMarks(tick.text, { x: layout.rightTickX, y: tick.pos + lower, size, font })),
      ...richMarks(titles.x, { ...layout.xTitlePos, size, font, align: 'middle' }),
      ...richMarks(titles.y, { ...layout.yTitlePos, size, font, align: 'middle', turn: 'up' }),
      ...(layout.rightTitlePos ? richMarks(titles.right, { ...layout.rightTitlePos, size, font, align: 'middle', turn: 'down' }) : []),
      ...peakNames(drawing, layout),
      ...pairs.map(({ text }) => text),
      ...settings.notes.flatMap((note) => richMarks(note.text, { x: note.x, y: note.y, size, font })),
    ],
  }
}

/** The same marks for a panel that stands somewhere on a page. */
export function movedMarks(marks: PanelMarks, dx: number, dy: number): PanelMarks {
  const box = (area: PlotArea): PlotArea => ({ ...area, left: round2(area.left + dx), top: round2(area.top + dy) })
  const lines = (all: MarkLines): MarkLines => ({ ...all, ends: all.ends.map(([x1, y1, x2, y2]) => [round2(x1 + dx), round2(y1 + dy), round2(x2 + dx), round2(y2 + dy)]) })
  const texts = (all: MarkText[]) => all.map((text) => ({ ...text, x: round2(text.x + dx), y: round2(text.y + dy) }))
  return {
    ...marks,
    plot: box(marks.plot),
    grid: lines(marks.grid),
    frame: lines(marks.frame),
    marks: lines(marks.marks),
    legend: marks.legend && {
      box: box(marks.legend.box),
      keys: marks.legend.keys.map((key) => ({ ...key, left: round2(key.left + dx), right: round2(key.right + dx), y: round2(key.y + dy) })),
      texts: texts(marks.legend.texts),
    },
    texts: texts(marks.texts),
  }
}
