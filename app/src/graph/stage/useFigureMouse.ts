import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useApp } from '../../shared/app.ts'
import type { AxisSettings, DrawnAxis, Drawing, GraphSettings } from '../../shared/engine.ts'
import { useGraph } from '../../shared/graph/editor.ts'
import type { FigureLayout } from '../../shared/figure/figureLayout.ts'
import { nearestPoint, partAt, type PointHit, type PointMm } from '../../shared/figure/hitTest.ts'
import { clamp, round2 } from '../../shared/figure/units.ts'
import type { PointChoice } from '../../shared/graph/usePoint.ts'
import type { Stage } from './useStage.ts'

/** How near the mouse must be to a point, in millimetres */
const REACH = 2.4
/** A smaller area is only an unsteady click. In millimetres */
const SMALLEST_AREA = 2
/** The same for a movement, in pixels */
const SMALLEST_MOVE = 3

type Drag =
  | { kind: 'pan'; left: number; top: number }
  | { kind: 'region' | 'part'; from: PointMm }
  | { kind: 'legend'; dx: number; dy: number; row: number }
  | { kind: 'note'; note: number; dx: number; dy: number }

export interface Region {
  left: number
  top: number
  width: number
  height: number
}

/** What is dragged at the moment. It is sent to the engine once, at the end. */
export type Moved = { from: GraphSettings } & Partial<Pick<GraphSettings, 'legend_at' | 'notes'>>

const between = (a: PointMm, b: PointMm): Region => ({ left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) })

interface FigureMouse {
  settings: GraphSettings
  drawing: Drawing
  layout: FigureLayout
  stage: Stage
  point: PointChoice
  scrollBox: { current: HTMLDivElement | null }
  onMove: (moved: Moved | null) => void
}

/** Rounds a dragged limit to about two digits of the shown range, because 12.4 is easier to read than 12.3981. */
function roundLimit(value: number, span: number): number {
  const unit = 10 ** (Math.floor(Math.log10(span)) - 1)
  return Number((Math.round(value / unit) * unit).toPrecision(8))
}

function limits(axis: DrawnAxis, a: number, b: number): Partial<AxisSettings> {
  const [low, high] = a < b ? [a, b] : [b, a]
  if (axis.kind === 'date') return { low: Math.round(low), high: Math.round(high), step: null }
  if (axis.log) return { low: Number(low.toPrecision(2)), high: Number(high.toPrecision(2)), step: null }
  return { low: roundLimit(low, high - low), high: roundLimit(high, high - low), step: null }
}

/** Everything the mouse does on the page. */
export function useFigureMouse({ settings, drawing, layout, stage, point, scrollBox, onMove }: FigureMouse) {
  const { say } = useApp()
  const editor = useGraph()
  const drag = useRef<{ what: Drag; x: number; y: number; far: boolean } | null>(null)
  const moved = useRef<Moved | null>(null)
  const [region, setRegion] = useState<Region | null>(null)
  const [tip, setTip] = useState<PointHit | null>(null)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const place = (event: PointerEvent<HTMLElement>): PointMm => {
    const box = event.currentTarget.getBoundingClientRect()
    return { x: ((event.clientX - box.left) / box.width) * layout.page.width, y: ((event.clientY - box.top) / box.height) * layout.page.height }
  }
  const find = (at: PointMm) => nearestPoint(settings, drawing, layout, at, stage.tool === 'reader' ? Infinity : REACH, editor.curve?.key)
  const inPlot = ({ x, y }: PointMm): PointMm => ({
    x: clamp(x, layout.plot.left, layout.plot.left + layout.plot.width),
    y: clamp(y, layout.plot.top, layout.plot.top + layout.plot.height),
  })
  const start = (event: PointerEvent<HTMLElement>, next: Drag) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { what: next, x: event.clientX, y: event.clientY, far: false }
    moved.current = null
    setTip(null)
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    const view = scrollBox.current
    event.currentTarget.focus({ preventScroll: true }) // An open text field sends its text now.
    stage.setOpenNote(null)
    stage.setPart(null)
    const at = place(event)
    if (stage.tool === 'pan') return start(event, { kind: 'pan', left: view?.scrollLeft ?? 0, top: view?.scrollTop ?? 0 })
    if (stage.tool === 'region' || stage.tool === 'part') {
      if (drawing.x_axis.kind === 'names') return say('This tool needs number axes. This graph has names on its X axis.')
      if (stage.tool === 'part' && drawing.bars) return say('This tool needs a curve. A histogram has none.')
      const hit = stage.tool === 'part' && find(at)
      if (hit) editor.pickCurve(drawing.curves[hit.curve].key)
      return start(event, { kind: stage.tool, from: at })
    }
    if (stage.tool === 'text') {
      editor.change({ notes: [...settings.notes, { x: round2(at.x), y: round2(at.y), text: 'New text' }] })
      stage.choose('pointer')
      return stage.setOpenNote(settings.notes.length)
    }
    const part = partAt(settings, drawing, layout, at)
    if (typeof part === 'object') {
      const note = settings.notes[part.note]
      return start(event, { kind: 'note', note: part.note, dx: at.x - note.x, dy: at.y - note.y })
    }
    if (part === 'legend' && layout.legend) {
      const { x, y, rowHeight } = layout.legend
      return start(event, { kind: 'legend', dx: at.x - x, dy: at.y - y, row: Math.floor((at.y - y - 0.6) / rowHeight) })
    }
    if (part === 'marks') {
      point.forget()
      return editor.showPane('errors')
    }
    const hit = find(at)
    if (hit) {
      void point.pick(hit)
      if (stage.tool === 'pointer' && (editor.pane === 'axes' || editor.pane === 'page')) editor.showPane('plot')
      return
    }
    point.forget()
    if (part === 'x_axis' || part === 'y_axis' || part === 'right_axis') editor.showPane('axes')
  }

  const move = (at: PointMm, clientX: number, clientY: number) => {
    if (!drag.current) return
    const { what: now, x, y } = drag.current
    drag.current.far ||= Math.hypot(clientX - x, clientY - y) >= SMALLEST_MOVE
    if (!drag.current.far) return
    const view = scrollBox.current
    if (now.kind === 'pan' && view) {
      view.scrollTo(now.left + x - clientX, now.top + y - clientY)
    }
    if (now.kind === 'region') setRegion(between(inPlot(now.from), inPlot(at)))
    if (now.kind === 'part') setRegion({ ...between(inPlot(now.from), inPlot(at)), top: layout.plot.top, height: layout.plot.height })
    if (now.kind === 'legend' && layout.legend) {
      const { plot, legend } = layout
      const part = (value: number, room: number) => (room > 0 ? round2(clamp(value / room, 0, 1)) : 0)
      const pad = 1.8 // The same free room as in `placeLegend`
      moved.current = { from: settings, legend_at: [part(at.x - now.dx - plot.left - pad, plot.width - legend.width - 2 * pad), part(at.y - now.dy - plot.top - pad, plot.height - legend.height - 2 * pad)] }
      onMove(moved.current)
    }
    if (now.kind === 'note') {
      const { width, height } = layout.page
      const next = { x: round2(clamp(at.x - now.dx, 0, width - 3)), y: round2(clamp(at.y - now.dy, 3, height)) }
      moved.current = { from: settings, notes: settings.notes.map((note, index) => (index === now.note ? { ...note, ...next } : note)) }
      onMove(moved.current)
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const at = place(event)
    const { clientX, clientY } = event
    cancelAnimationFrame(frame.current)
    // One step for each picture of the screen is enough, also with a very fast mouse.
    frame.current = requestAnimationFrame(() => {
      if (drag.current) return move(at, clientX, clientY)
      const next = stage.tool === 'pointer' || stage.tool === 'reader' ? find(at) : null
      setTip((before) => (before?.curve === next?.curve && before?.point === next?.point && before?.excluded === next?.excluded && before?.group === next?.group ? before : next))
    })
  }

  const showRegion = (area: Region) => {
    const right = drawing.right_axis
    const [top, bottom] = [area.top, area.top + area.height]
    editor.change({
      x_axis: limits(drawing.x_axis, layout.valueAtX(area.left), layout.valueAtX(area.left + area.width)),
      y_axis: limits(drawing.y_axis, layout.valueAtY(top), layout.valueAtY(bottom)),
      ...(right ? { right_axis: limits(right, layout.valueAtY(top, true), layout.valueAtY(bottom, true)) } : {}),
    })
    stage.choose('pointer')
    say('Showing the area you chose.', { text: 'Fit all data', run: stage.fitData })
  }

  /** The chosen part stays, with a window beside it. */
  const choosePart = ({ left, width }: Region) => {
    const { low, high } = limits(drawing.x_axis, layout.valueAtX(left), layout.valueAtX(left + width))
    stage.choose('pointer')
    if (low! < high!) stage.setPart({ low: low!, high: high! })
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (!drag.current) return
    cancelAnimationFrame(frame.current)
    move(place(event), event.clientX, event.clientY)
    const { what: now, far } = drag.current
    drag.current = null
    setRegion(null)
    if (now.kind === 'region') {
      const area = between(inPlot(now.from), inPlot(place(event)))
      if (area.width >= SMALLEST_AREA && area.height >= SMALLEST_AREA) showRegion(area)
    } else if (now.kind === 'part') {
      const area = between(inPlot(now.from), inPlot(place(event)))
      if (area.width >= SMALLEST_AREA) choosePart(area)
    } else if (far && moved.current) {
      const { from: _, ...changes } = moved.current
      editor.change(changes)
    } else if (now.kind === 'note') stage.setOpenNote(now.note)
    else if (now.kind === 'legend') {
      editor.pickCurve(layout.legend!.curves[clamp(now.row, 0, layout.legend!.curves.length - 1)].key)
      editor.showPane('plot')
    }
  }
  const onPointerLeave = () => {
    if (drag.current) return
    cancelAnimationFrame(frame.current)
    setTip(null)
  }

  return { region, tip, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onPointerLeave } }
}
