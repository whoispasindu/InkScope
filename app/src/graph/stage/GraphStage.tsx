import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { describePoint } from '../describePoint.ts'
import { useGraph } from '../editor.ts'
import { Figure } from '../figure/Figure.tsx'
import { layoutFigure } from '../figure/figureLayout.ts'
import { pointPlace } from '../figure/hitTest.ts'
import type { PointChoice } from '../usePoint.ts'
import { GraphTools } from './GraphTools.tsx'
import { NoteField } from './NoteField.tsx'
import { PointReader } from './PointReader.tsx'
import { Rulers } from './Rulers.tsx'
import { useFigureMouse, type Moved } from './useFigureMouse.ts'
import { MARGIN, type Stage } from './useStage.ts'

interface GraphStageProps {
  stage: Stage
  point: PointChoice
  onShowData: () => void
}

/** The desk with the page on it, its rulers and its tools. */
export function GraphStage({ stage, point, onShowData }: GraphStageProps) {
  const { shown, problem, settings, showPane } = useGraph()
  const box = useRef<HTMLDivElement>(null)
  const [scroll, setScroll] = useState({ left: 0, top: 0 })
  const { zoom, room, setRoom, zoomBy } = stage
  const { page } = settings
  const width = page.width * zoom
  const height = page.height * zoom
  const desk = { width: Math.max(room.width, width + MARGIN), height: Math.max(room.height, height + MARGIN) }
  const left = Math.round((desk.width - width) / 2)
  const top = Math.round((desk.height - height) / 2)

  useLayoutEffect(() => {
    const element = box.current!
    const measure = () => setRoom(element.clientWidth, element.clientHeight)
    const watch = new ResizeObserver(measure)
    watch.observe(element)
    measure()
    return () => watch.disconnect()
  }, [setRoom])

  // The middle of the view stays in the middle when the zoom changes.
  const before = useRef({ zoom, left, top })
  useLayoutEffect(() => {
    const old = before.current
    const element = box.current!
    before.current = { zoom, left, top }
    if (old.zoom === zoom) return
    const middle = (start: number, size: number, from: number, to: number) => ((start + size / 2 - from) / old.zoom) * zoom + to - size / 2
    element.scrollTo(middle(element.scrollLeft, element.clientWidth, old.left, left), middle(element.scrollTop, element.clientHeight, old.top, top))
  }, [zoom, left, top])

  const wheel = useRef(zoomBy)
  useEffect(() => {
    wheel.current = zoomBy
  })
  useEffect(() => {
    const element = box.current!
    const turn = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      wheel.current(Math.exp(-event.deltaY * 0.0015))
    }
    element.addEventListener('wheel', turn, { passive: false })
    return () => element.removeEventListener('wheel', turn)
  }, [])

  return (
    <div className="graph-stage">
      <GraphTools stage={stage} onPane={showPane} />
      <div className="graph-desk">
        <Rulers zoom={zoom} page={page} left={left - scroll.left} top={top - scroll.top} room={room} />
        <div ref={box} className="graph-scroll" onScroll={(event) => setScroll({ left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop })} tabIndex={-1}>
          <div style={{ position: 'relative', width: desk.width, height: desk.height }}>
            {shown && !problem && <Page stage={stage} point={point} place={{ left, top }} desk={desk} view={{ ...room, ...scroll, box }} onShowData={onShowData} />}
          </div>
        </div>
        {problem && <div className="graph-need"><p role="alert">{problem}</p></div>}
      </div>
    </div>
  )
}

interface PageProps {
  stage: Stage
  point: PointChoice
  place: { left: number; top: number }
  desk: { width: number; height: number }
  view: { left: number; top: number; width: number; height: number; box: { current: HTMLDivElement | null } }
  onShowData: () => void
}

/** The page itself, with what the mouse and the keys do on it. */
function Page({ stage, point, place, desk, view, onShowData }: PageProps) {
  const { shown, name, table, busy, curve, change } = useGraph()
  const { drawing } = shown!
  const [moved, setMoved] = useState<Moved | null>(null)
  // A dragged legend or text stays where it is until the new settings arrive.
  const settings = useMemo(() => {
    if (moved?.from !== shown!.settings) return shown!.settings
    const { from, ...changes } = moved
    return { ...from, ...changes }
  }, [moved, shown])
  const layout = useMemo(() => layoutFigure(settings, drawing), [settings, drawing])
  const mouse = useFigureMouse({ settings: shown!.settings, drawing, layout, stage, point, scrollBox: view.box, onMove: setMoved })
  const { zoom } = stage

  const hit = mouse.tip ?? point.hit
  const mark = hit && pointPlace(settings, drawing, layout, hit)
  const { plot } = layout
  const inside = mark && mark.x >= plot.left - 0.1 && mark.x <= plot.left + plot.width + 0.1 && mark.y >= plot.top - 0.1 && mark.y <= plot.top + plot.height + 0.1
  const text = hit && describePoint(settings, drawing, table, hit.curve, hit.point)
  const showsTip = mouse.tip && !(point.hit && mouse.tip.curve === point.hit.curve && mouse.tip.point === point.hit.point)

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'Escape') {
      point.forget()
      stage.choose('pointer')
      return
    }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.key]
    if (!step || event.ctrlKey || event.metaKey || !layout.shown.length) return
    event.preventDefault()
    const index = drawing.curves.findIndex((item) => item.key === (point.hit ? drawing.curves[point.hit.curve].key : curve?.key))
    const order = layout.shown.map((item) => drawing.curves.indexOf(item))
    const now = point.hit ?? { curve: order.includes(index) ? index : order[0], point: -1 }
    const otherCurve = event.key === 'ArrowUp' || event.key === 'ArrowDown' || settings.kind === 'column'
    if (otherCurve) {
      const next = order[(order.indexOf(now.curve) + step + order.length) % order.length]
      return void point.pick({ curve: next, point: Math.max(0, Math.min(drawing.curves[next].x.length - 1, now.point)) })
    }
    const last = (drawing.bars?.counts.length ?? drawing.curves[now.curve].x.length) - 1
    void point.pick({ curve: now.curve, point: Math.max(0, Math.min(last, now.point + step)) })
  }

  const note = stage.openNote === null ? undefined : settings.notes[stage.openNote]
  const setNote = (value: string | null) => {
    const notes = settings.notes.flatMap((item, index) => (index !== stage.openNote ? [item] : value ? [{ ...item, text: value }] : []))
    change({ notes })
    stage.setOpenNote(null)
  }
  const onLeft = mark ? mark.x * zoom + place.left - view.left < view.width / 2 : false
  const onTop = mark ? mark.y * zoom + place.top - view.top < view.height / 2 : false

  return (
    <>
      <div
        className={`graph-page ${stage.tool}${busy ? ' busy' : ''}`}
        style={{ ...place, width: layout.page.width * zoom, height: layout.page.height * zoom }}
        tabIndex={0}
        role="application"
        aria-label={`Graph ${name}. Left and right arrow keys read the points, up and down change the curve.`}
        onKeyDown={onKeyDown}
        {...mouse.handlers}
      >
        <Figure settings={settings} drawing={drawing} layout={layout} zoom={zoom} selectedKey={layout.shown.length > 1 ? curve?.key : null} mark={inside ? mark : null} cross={stage.tool === 'reader'} />
        {mouse.region && <div className="graph-region" style={{ left: mouse.region.left * zoom, top: mouse.region.top * zoom, width: mouse.region.width * zoom, height: mouse.region.height * zoom }} />}
      </div>
      {showsTip && text && mark && (
        <div className="graph-tip" style={{ left: Math.min(place.left + mark.x * zoom + 14, desk.width - 200), top: Math.max(view.top + 4, place.top + mark.y * zoom - 86) }}>
          <strong>{text.name}</strong>
          {text.rows.filter(([title]) => title !== 'From').map(([title, value]) => <div key={title}>{title}: {value}</div>)}
        </div>
      )}
      {point.hit && !mouse.tip && text && mark && (
        <div className="graph-reader-place" style={{ width: view.width, height: view.height }}>
          <PointReader text={text} place={{ [onLeft ? 'right' : 'left']: 14, [onTop ? 'bottom' : 'top']: 12 }} onClose={point.forget} onShowData={onShowData} />
        </div>
      )}
      {note && (
        <div className="graph-note" style={{ left: Math.max(4, Math.min(desk.width - 300, place.left + note.x * zoom)), top: place.top + note.y * zoom + 8 }}>
          <NoteField key={stage.openNote} text={note.text} onDone={setNote} />
        </div>
      )}
    </>
  )
}
