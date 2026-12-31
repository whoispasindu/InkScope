import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useApp } from '../shared/app.ts'
import type { DrawnFigure } from '../shared/engine.ts'
import { nearestPoint, pointPlace, type PointMm } from '../shared/figure/hitTest.ts'
import { MarkTexts } from '../shared/figure/MarkTexts.tsx'
import type { PageLayout } from '../shared/figure/pageLayout.ts'
import { fontFamily, round2 } from '../shared/figure/units.ts'
import { describePoint } from '../shared/graph/describePoint.ts'
import type { Hit, PointChoice } from '../shared/graph/usePoint.ts'
import { kindInfo } from '../shared/graphKinds.ts'
import { PointTip } from '../shared/graph/PointTip.tsx'
import { Icon } from '../shared/Icon.tsx'
import { Desk, type DeskPlace } from '../shared/stage/Desk.tsx'
import { useAway } from '../shared/useAway.ts'
import { bareTag } from './layouts.ts'
import { usePage } from './pageContext.ts'
import { PagePanel } from './PagePanel.tsx'
import { PageTools } from './PageTools.tsx'

/** How near the mouse must be to a point, in millimetres. */
const REACH = 2.4
/** The list of graphs scrolls if it needs more, in pixels. The same number is in page.css. */
const ADD_MENU_HEIGHT = 230
/** Minimum drag distance in pixels before swapping two panels. */
const SWAP_DRAG_PX = 5

type DragState =
  | { kind: 'pan'; x: number; y: number; left: number; top: number }
  | { kind: 'panel'; from: number; x: number; y: number; dragging: boolean; over: number | null; wasOpen: boolean }

/** The desk with the multi-graph page, rulers, toolbar, panel drag-swap and point tooltips. */
export function PageStage({ point }: { point: PointChoice | null }) {
  const { drawn, layout, problem, zoom, size } = usePage()

  return (
    <div className="stage">
      <PageTools />
      <Desk zoom={zoom} page={size} over={problem ? <div className="desk-need"><p role="alert">{problem}</p></div> : undefined}>
        {(desk) => drawn && layout && <PageCanvas drawn={drawn} layout={layout} desk={desk} point={point} />}
      </Desk>
    </div>
  )
}

interface PageCanvasProps {
  drawn: DrawnFigure
  layout: PageLayout
  desk: DeskPlace
  point: PointChoice | null
}

function PageCanvas({ drawn, layout, desk, point }: PageCanvasProps) {
  const {
    project,
    figure,
    busy,
    place,
    tab,
    tool,
    zoom: { zoom },
    curveKey,
    addingAt,
    setTab,
    setAddingAt,
    selectPanel,
    swapPanels,
  } = usePage()

  const drag = useRef<DragState | null>(null)
  const frame = useRef(0)
  const [draggingPanel, setDraggingPanel] = useState(false)
  const [dropTarget, setDropTarget] = useState<number | null>(null)
  const [hover, setHover] = useState<{ place: number; hit: Hit } | null>(null)

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const pageMm = (event: PointerEvent<HTMLElement>): PointMm => {
    const box = event.currentTarget.getBoundingClientRect()
    return {
      x: ((event.clientX - box.left) / box.width) * drawn.width,
      y: ((event.clientY - box.top) / box.height) * drawn.height,
    }
  }

  const panelAt = (at: PointMm): number =>
    drawn.panels.findIndex((panel) => at.x >= panel.x && at.x <= panel.x + panel.width && at.y >= panel.y && at.y <= panel.y + panel.height)

  const hitAt = (at: PointMm): { place: number; hit: Hit } | null => {
    const index = panelAt(at)
    if (index < 0) return null
    const panel = drawn.panels[index]
    const panelLayout = layout.panels[index]
    if (!panel.settings || !panel.drawing || !panelLayout) return null
    const local: PointMm = { x: at.x - panel.x, y: at.y - panel.y }
    const hit = nearestPoint(panel.settings, panel.drawing, panelLayout, local, REACH, index === place ? curveKey : null)
    return hit ? { place: index, hit } : null
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return
    event.preventDefault()
    const targetPanel = (event.target as HTMLElement).closest<HTMLElement>('[data-panel]')
    if (targetPanel) targetPanel.focus({ preventScroll: true })
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (tool === 'pan') {
      const box = desk.view.box.current
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { kind: 'pan', x: event.clientX, y: event.clientY, left: box?.scrollLeft ?? 0, top: box?.scrollTop ?? 0 }
      setHover(null)
      return
    }
    const index = panelAt(pageMm(event))
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      kind: 'panel',
      from: index,
      x: event.clientX,
      y: event.clientY,
      dragging: false,
      over: null,
      wasOpen: addingAt === index,
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const at = pageMm(event)
    const { clientX, clientY } = event
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const current = drag.current
      if (current?.kind === 'pan') {
        desk.view.box.current?.scrollTo(current.left + current.x - clientX, current.top + current.y - clientY)
        return
      }
      if (current?.kind === 'panel') {
        const canDrag = current.from >= 0 && drawn.panels[current.from]?.graph !== ''
        if (!canDrag) return
        if (!current.dragging && Math.hypot(clientX - current.x, clientY - current.y) > SWAP_DRAG_PX) {
          current.dragging = true
          setDraggingPanel(true)
          setHover(null)
        }
        if (current.dragging) {
          const over = panelAt(at)
          const target = over >= 0 && over !== current.from ? over : null
          current.over = target
          setDropTarget((prev) => (prev === target ? prev : target))
        }
        return
      }
      if (tool !== 'pointer' || addingAt !== null) return
      const next = hitAt(at)
      setHover((prev) =>
        prev?.place === next?.place && prev?.hit.curve === next?.hit.curve && prev?.hit.point === next?.hit.point ? prev : next,
      )
    })
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    cancelAnimationFrame(frame.current)
    const current = drag.current
    drag.current = null
    setDraggingPanel(false)
    setDropTarget(null)
    if (!current || event.type === 'pointercancel' || current.kind === 'pan') return

    if (current.dragging) {
      if (current.over !== null) swapPanels(current.from, current.over)
      return
    }

    const index = current.from
    if (index < 0) {
      setAddingAt(null)
      return
    }

    const clicked = drawn.panels[index]
    if (!clicked) return
    if (!clicked.graph) {
      selectPanel(index, tab === 'page' ? 'panel' : tab)
      setAddingAt(current.wasOpen ? null : index)
      return
    }

    setAddingAt(null)
    const found = hitAt(pageMm(event))
    const hit = found && found.place === index ? found.hit : null
    if (index === place) {
      if (tab === 'page') setTab('panel')
      if (hit && point) void point.pick(hit)
      else point?.forget()
      return
    }
    const hitKey = hit && clicked.drawing ? clicked.drawing.curves[hit.curve]?.key : undefined
    selectPanel(index, tab === 'page' ? 'panel' : tab, hitKey)
  }

  const onPointerLeave = () => {
    if (drag.current) return
    cancelAnimationFrame(frame.current)
    setHover(null)
  }

  const handleActivate = useCallback(
    (index: number) => {
      const target = drawn.panels[index]
      if (!target) return
      selectPanel(index, tab === 'page' ? 'panel' : tab)
      if (!target.graph) setAddingAt(index)
      else setAddingAt(null)
    },
    [drawn.panels, selectPanel, tab, setAddingAt],
  )

  const handleEscape = useCallback(() => {
    point?.forget()
    setAddingAt(null)
  }, [point, setAddingAt])

  const activeTip = addingAt === null ? hover : null
  const tipPanel = activeTip ? drawn.panels[activeTip.place] : null
  const tipLayout = activeTip ? layout.panels[activeTip.place] : null
  const tipMark =
    activeTip && tipPanel?.settings && tipPanel.drawing && tipLayout
      ? pointPlace(tipPanel.settings, tipPanel.drawing, tipLayout, activeTip.hit)
      : null
  const tipTable = tipPanel?.settings ? project.tables.find((table) => table.id === tipPanel.settings!.table) : null
  const tipText =
    activeTip && tipPanel?.settings && tipPanel.drawing && tipTable
      ? describePoint(tipPanel.settings, tipPanel.drawing, tipTable, activeTip.hit.curve, activeTip.hit.point)
      : null

  const pickedPanel = drawn.panels[place] ?? null
  const pickedLayout = layout.panels[place] ?? null
  const pickedHit = point?.hit
  const pickedMark = useMemo(
    () => (pickedHit && pickedPanel?.settings && pickedPanel.drawing && pickedLayout ? pointPlace(pickedPanel.settings, pickedPanel.drawing, pickedLayout, pickedHit) : null),
    [pickedHit, pickedPanel, pickedLayout],
  )

  const addingPanel = addingAt !== null ? drawn.panels[addingAt] ?? null : null

  return (
    <>
      <div
        className={`desk-page page-paper ${tool}${busy ? ' busy' : ''}${draggingPanel ? ' dragging' : ''}`}
        style={{
          ...desk.place,
          width: round2(drawn.width * zoom),
          height: round2(drawn.height * zoom),
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerLeave}
      >
        {drawn.panels.map((panel, index) => {
          const panelMark = activeTip?.place === index ? tipMark : index === place ? pickedMark : null
          const tag = bareTag(figure.letters, index)
          const label = `Panel ${tag}, ${panel.graph ? panel.name : 'empty'}`
          return (
            <PagePanel
              key={index}
              index={index}
              panel={panel}
              layout={layout.panels[index] ?? null}
              zoom={zoom}
              selected={index === place}
              dropTarget={index === dropTarget}
              selectedKey={index === place ? curveKey : null}
              mark={panelMark}
              label={label}
              onActivate={handleActivate}
              onEscape={handleEscape}
            />
          )
        })}

        <svg
          className="page-letters"
          viewBox={`0 0 ${drawn.width} ${drawn.height}`}
          width={round2(drawn.width * zoom)}
          height={round2(drawn.height * zoom)}
          fontFamily={fontFamily(drawn.font)}
          aria-hidden="true"
        >
          <MarkTexts texts={layout.letters} />
        </svg>
      </div>

      {activeTip && tipPanel && tipMark && tipText && (
        <PointTip text={tipText} x={desk.place.left + (tipPanel.x + tipMark.x) * zoom} y={desk.place.top + (tipPanel.y + tipMark.y) * zoom} desk={desk.desk} view={desk.view} />
      )}

      {addingAt !== null && addingPanel && (
        <AddGraphMenu
          place={addingAt}
          left={Math.max(6, Math.min(desk.place.left + (addingPanel.x + addingPanel.width / 2) * zoom - 110, desk.desk.width - 232))}
          top={Math.max(desk.view.top + 6, Math.min(desk.place.top + (addingPanel.y + addingPanel.height / 2) * zoom + 18, desk.view.top + desk.view.height - ADD_MENU_HEIGHT - 6))}
          onClose={() => setAddingAt(null)}
        />
      )}
    </>
  )
}

function AddGraphMenu({ place, left, top, onClose }: { place: number; left: number; top: number; onClose: () => void }) {
  const { makeGraph } = useApp()
  const { project, figure, setPanelGraph } = usePage()
  const box = useAway<HTMLDivElement>(true, onClose)
  const currentGraph = figure.panels[place]?.graph ?? ''

  useEffect(() => {
    box.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus()
  }, [box])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const buttons = [...(box.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)') ?? [])]
    const now = buttons.indexOf(document.activeElement as HTMLButtonElement)
    buttons.at((now + step + (now < 0 && step < 0 ? 1 : 0)) % buttons.length)?.focus()
  }

  return (
    <div
      ref={box}
      className="pop menu page-add-menu"
      role="menu"
      aria-label="Choose a graph"
      style={{ left, top }}
      onKeyDown={onKeyDown}
    >
      {project.graphs.map((graph) => {
        const { icon, color } = kindInfo(graph.kind)
        return (
          <button
            key={graph.id}
            type="button"
            role="menuitem"
            onClick={() => {
              onClose()
              setPanelGraph(place, graph.id)
            }}
          >
            <Icon name={icon} size={16} color={color} />
            <span className="cut">{graph.name}</span>
            {graph.id === currentGraph && <Icon name="tick" />}
          </button>
        )
      })}
      {project.tables[0] && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose()
            makeGraph({ table: project.tables[0].id })
          }}
        >
          <Icon name="plus" size={16} />
          <span className="cut">New graph</span>
        </button>
      )}
    </div>
  )
}
