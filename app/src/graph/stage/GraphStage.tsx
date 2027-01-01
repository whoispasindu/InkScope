import { useMemo, useState, type KeyboardEvent } from 'react'
import { useApp } from '../../shared/app.ts'
import type { DrawnCurve } from '../../shared/engine.ts'
import { ExcludeDialog } from '../../shared/ExcludeDialog.tsx'
import { isSpread, isXY } from '../../shared/figure/curves.ts'
import { describePoint } from '../../shared/graph/describePoint.ts'
import { useGraph } from '../../shared/graph/editor.ts'
import { PointTip } from '../../shared/graph/PointTip.tsx'
import { Figure } from '../../shared/figure/Figure.tsx'
import { layoutFigure } from '../../shared/figure/figureLayout.ts'
import { pointPlace, type PointHit } from '../../shared/figure/hitTest.ts'
import { Desk, type DeskPlace } from '../../shared/stage/Desk.tsx'
import type { PointChoice } from '../../shared/graph/usePoint.ts'
import { whole } from '../../shared/text.ts'
import { curveAnalysis } from '../curveAnalysis.ts'
import { GraphTools } from './GraphTools.tsx'
import { NoteField } from './NoteField.tsx'
import { PartWindow } from './PartWindow.tsx'
import { PointReader } from './PointReader.tsx'
import { useFigureMouse, type Moved } from './useFigureMouse.ts'
import type { Stage } from './useStage.ts'

interface GraphStageProps {
  stage: Stage
  point: PointChoice
  onShowData: () => void
}

/** The desk with the page on it, its rulers and its tools. */
export function GraphStage({ stage, point, onShowData }: GraphStageProps) {
  const { shown, problem, settings, showPane } = useGraph()
  return (
    <div className="stage">
      <GraphTools stage={stage} onPane={showPane} />
      <Desk zoom={stage} page={settings.page} over={problem && <div className="desk-need"><p role="alert">{problem}</p></div>}>
        {(desk) => shown && !problem && <Page stage={stage} point={point} {...desk} onShowData={onShowData} />}
      </Desk>
    </div>
  )
}

interface PageProps extends DeskPlace {
  stage: Stage
  point: PointChoice
  onShowData: () => void
}

/** The place of the window beside a chosen part: on the right, or on the left if there is no room */
const PART_WINDOW = 244
function partPlace(left: number, right: number, view: DeskPlace['view']): number {
  return right + PART_WINDOW < view.left + view.width ? right + 8 : Math.max(view.left + 4, left - PART_WINDOW)
}

/** Where the arrow keys go on from. An excluded point lies between two others. */
function placeInCurve(curve: DrawnCurve, hit: PointHit, step: number): number {
  if (!hit.excluded) return hit.point
  const after = curve.row_id.findIndex((row) => row > curve.excluded[hit.point].row)
  const next = after < 0 ? curve.row_id.length : after
  return step > 0 ? next - 1 : next
}

/** The page itself, with what the mouse and the keys do on it. */
function Page({ stage, point, place, desk, view, onShowData }: PageProps) {
  const { shown, name, table, busy, curve, change } = useGraph()
  const { drawing } = shown!
  const { change: send, say } = useApp()
  const [excluding, setExcluding] = useState(false)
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
  const text = hit && describePoint(settings, drawing, table, hit)
  const showsTip = mouse.tip && !(point.hit && mouse.tip.curve === point.hit.curve && mouse.tip.point === point.hit.point && mouse.tip.excluded === point.hit.excluded && mouse.tip.group === point.hit.group)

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
    if (isSpread(settings.kind)) return pickGroup(step)
    const index = drawing.curves.findIndex((item) => item.key === (point.hit ? drawing.curves[point.hit.curve].key : curve?.key))
    const order = layout.shown.map((item) => drawing.curves.indexOf(item))
    const now = point.hit ? { ...point.hit, point: placeInCurve(drawing.curves[point.hit.curve], point.hit, step) } : { curve: order.includes(index) ? index : order[0], point: -1 }
    const otherCurve = event.key === 'ArrowUp' || event.key === 'ArrowDown' || settings.kind === 'column'
    if (otherCurve) {
      const next = order[(order.indexOf(now.curve) + step + order.length) % order.length]
      return void point.pick({ curve: next, point: Math.max(0, Math.min(drawing.curves[next].x.length - 1, now.point)) })
    }
    const last = (drawing.bars?.counts.length ?? drawing.curves[now.curve].x.length) - 1
    void point.pick({ curve: now.curve, point: Math.max(0, Math.min(last, now.point + step)) })
  }

  /** In a graph of groups, the arrow keys go from one group to the next. */
  const pickGroup = (step: number) => {
    const all = drawing.curves.flatMap((item, place) => (layout.styleOf(item).show ? item.groups.map(({ at }, i) => ({ curve: place, point: i, at })) : [])).toSorted((a, b) => a.at - b.at)
    const now = all.findIndex((one) => point.hit?.group && one.curve === point.hit.curve && one.point === point.hit.point)
    const next = all[(now + step + all.length) % all.length] ?? all[0]
    if (next) void point.pick({ curve: next.curve, point: next.point, group: true })
  }

  const hitCurve = point.hit && drawing.curves[point.hit.curve]
  const gone = point.hit?.excluded ? hitCurve?.excluded[point.hit.point] : undefined
  const row = gone?.row ?? (point.hit?.group ? undefined : hitCurve?.row_id[point.hit!.point])
  const putBack = async () => {
    if (await send('put_back_values', { table: table.id, cells: gone!.columns.map((column) => ({ row: gone!.row, column })) })) say('The point is back in every graph and analysis.')
  }
  const { part } = stage
  const partLeft = part && layout.x(Math.max(part.low, layout.valueAtX(plot.left)))
  const partRight = part && layout.x(Math.min(part.high, layout.valueAtX(plot.left + plot.width)))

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
        className={`desk-page ${stage.tool}${busy ? ' busy' : ''}`}
        style={{ ...place, width: layout.page.width * zoom, height: layout.page.height * zoom }}
        tabIndex={0}
        role="application"
        aria-label={`Graph ${name}. Left and right arrow keys read the points, up and down change the curve.`}
        onKeyDown={onKeyDown}
        {...mouse.handlers}
      >
        <Figure settings={settings} drawing={drawing} layout={layout} zoom={zoom} selectedKey={layout.shown.length > 1 ? curve?.key : null} mark={inside ? mark : null} cross={stage.tool === 'reader'} />
        {part && isXY(settings.kind) && <div className="graph-region" style={{ left: partLeft! * zoom, top: plot.top * zoom, width: (partRight! - partLeft!) * zoom, height: plot.height * zoom }} />}
        {mouse.region && <div className="graph-region" style={{ left: mouse.region.left * zoom, top: mouse.region.top * zoom, width: mouse.region.width * zoom, height: mouse.region.height * zoom }} />}
      </div>
      {showsTip && text && mark && <PointTip text={text} x={place.left + mark.x * zoom} y={place.top + mark.y * zoom} desk={desk} view={view} />}
      {point.hit && !mouse.tip && text && mark && (
        <div className="graph-reader-place" style={{ width: view.width, height: view.height }}>
          <PointReader text={text} place={{ [onLeft ? 'right' : 'left']: 14, [onTop ? 'bottom' : 'top']: 12 }} onClose={point.forget} onShowData={onShowData} action={gone ? { text: 'Put back', run: () => void putBack() } : row === undefined ? null : { text: 'Exclude this point…', run: () => setExcluding(true) }} />
        </div>
      )}
      {part && curve && isXY(settings.kind) && (
        <PartWindow curve={curve} part={part} left={partPlace(place.left + partLeft! * zoom, place.left + partRight! * zoom, view)} top={Math.max(view.top + 4, place.top + plot.top * zoom + 8)} onClose={() => stage.setPart(null)} />
      )}
      {excluding && hitCurve && row !== undefined && !gone && (
        <ExcludeDialog
          title="Exclude this point?"
          text={`${text?.name}, row ${whole(row)}: ${text?.rows.slice(0, 2).map(([key, value]) => `${key} = ${value}`).join(', ')}`}
          compare={{ name: text?.name ?? '', analysis: curveAnalysis('statistics', settings, hitCurve), key: hitCurve.key, cells: [{ row, column: hitCurve.column }] }}
          onExclude={async (reason) => {
            const done = await send('exclude_values', { table: table.id, cells: [{ row, column: hitCurve.column }], reason })
            if (done) say('Excluded. Undo or “Put back” brings it back.')
            return done
          }}
          onClose={() => setExcluding(false)}
        />
      )}
      {note && (
        <div className="graph-note" style={{ left: Math.max(4, Math.min(desk.width - 300, place.left + note.x * zoom)), top: place.top + note.y * zoom + 8 }}>
          <NoteField key={stage.openNote} text={note.text} onDone={setNote} />
        </div>
      )}
    </>
  )
}
