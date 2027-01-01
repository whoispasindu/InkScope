import type { DrawnGroup, GraphSettings } from '../engine.ts'
import type { FigureLayout } from './figureLayout.ts'
import { INK, PT } from './units.ts'

/** How much of its color the inside of a box or a violin has */
export const LIGHT = 0.18
/** How much thicker the median is than the other lines of a box */
const MEDIAN = 1.8
/** The ends of the thin lines, as a part of the box */
const CAP = 0.4
/** Half of the dark bar in a violin and of the plus sign of a mean, in millimetres */
const SMALL = 1.3

type Pen = CanvasRenderingContext2D

/** A place on the paper. A value that a logarithmic axis cannot show lies under the axis. */
function yOf(value: number, { plot, y }: FigureLayout): number {
  const place = y(value)
  return Number.isFinite(place) ? place : plot.top + plot.height + 5
}

const middleOf = ({ at, half }: DrawnGroup, { x }: FigureLayout) => ({ x: x(at), half: x(at + half) - x(at) })

function traceBox(pen: Pen, group: DrawnGroup, layout: FigureLayout, half: number): void {
  const { x } = middleOf(group, layout)
  const [low, high] = [yOf(group.box.q1, layout), yOf(group.box.q3, layout)]
  pen.rect(x - half, high, 2 * half, low - high)
}

/** The edge of a box or a violin. A group with only a few values has none. */
export function traceOutline(pen: Pen, group: DrawnGroup, layout: FigureLayout): void {
  const { x, half } = middleOf(group, layout)
  if (group.single) return
  if (!group.violin) return traceBox(pen, group, layout, half)
  const { x: wide, y } = group.violin
  const places = y.map((value) => yOf(value, layout))
  places.forEach((place, i) => (i ? pen.lineTo(x + half * wide[i], place) : pen.moveTo(x + half * wide[i], place)))
  for (let i = places.length - 1; i >= 0; i--) pen.lineTo(x - half * wide[i], places[i])
  pen.closePath()
}

/** The width of a violin at this value, from 0 to 1 */
function widthAt({ x, y }: NonNullable<DrawnGroup['violin']>, value: number): number {
  const next = y.findIndex((place) => place >= value)
  if (next <= 0) return x[Math.max(0, next)]
  return x[next - 1] + ((x[next] - x[next - 1]) * (value - y[next - 1])) / (y[next] - y[next - 1])
}

/** Edges, medians, thin lines and means. They lie over the points, as in `final_curves.py`. */
export function drawGroupLines(pen: Pen, settings: GraphSettings, layout: FigureLayout): void {
  const { left, top, width, height } = layout.plot
  pen.save()
  pen.beginPath()
  pen.rect(left, top, width, height)
  pen.clip()
  pen.setLineDash([])
  pen.lineCap = 'butt'
  for (const curve of layout.shown) {
    const style = layout.styleOf(curve)
    for (const group of curve.groups) {
      const { x, half } = middleOf(group, layout)
      const y = (name: keyof DrawnGroup['box']) => yOf(group.box[name], layout)
      const draw = (color: string, thick: number, ends: [x1: number, y1: number, x2: number, y2: number][]) => {
        pen.strokeStyle = color
        pen.lineWidth = style.width * PT * thick
        pen.beginPath()
        for (const [x1, y1, x2, y2] of ends) {
          pen.moveTo(x1, y1)
          pen.lineTo(x2, y2)
        }
        pen.stroke()
      }
      const across = (name: keyof DrawnGroup['box'], reach: number): [number, number, number, number] => [x - reach, y(name), x + reach, y(name)]
      pen.strokeStyle = style.color
      pen.lineWidth = style.width * PT
      pen.lineJoin = 'round'
      pen.beginPath()
      traceOutline(pen, group, layout)
      pen.stroke()
      if (group.single) draw(style.color, MEDIAN, [across('median', half)])
      else if (!group.violin) {
        draw(style.color, 1, [[x, y('q3'), x, y('high')], [x, y('q1'), x, y('low')], across('high', half * CAP), across('low', half * CAP)])
        draw(style.color, MEDIAN, [across('median', half)])
      } else if (settings.boxes.inside === 'box') {
        pen.fillStyle = style.color
        pen.beginPath()
        traceBox(pen, group, layout, SMALL)
        pen.fill()
        draw('#ffffff', MEDIAN, [across('median', SMALL)])
      } else if (settings.boxes.inside === 'lines') {
        const { violin } = group
        draw(style.color, 1, (['q1', 'median', 'q3'] as const).map((name) => across(name, half * widthAt(violin, group.box[name]))))
      }
      if (settings.boxes.mean) draw(INK, 1, [across('mean', SMALL), [x, y('mean') - SMALL, x, y('mean') + SMALL]])
    }
  }
  pen.restore()
}
