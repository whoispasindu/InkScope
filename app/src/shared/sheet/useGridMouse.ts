import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { areaOf, type Place } from './sheet.ts'
import type { CellActions } from './useCellActions.ts'
import { HEAD_WIDTH, ROW_HEIGHT, type useRowScroll } from './useRowScroll.ts'
import type { SheetState } from './useSheetState.ts'

type Drag = 'cells' | 'rows' | 'columns' | 'fill'

interface GridMouse {
  sheet: SheetState
  actions: CellActions
  cellWidth: number
  headHeight: number
  scroll: ReturnType<typeof useRowScroll>
  startEdit: (place: Place) => void
  /** The right mouse button, after the cell below the mouse is selected */
  onMenu: (x: number, y: number) => void
}

/** Selecting cells, rows and columns with the mouse, and dragging the corner of the selection to fill. */
export function useGridMouse(grid: GridMouse) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const [fillRow, setFillRow] = useState<number | null>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const now = useRef(grid)
  useEffect(() => {
    now.current = grid
  })

  /** Where the mouse is. Outside the table it is the nearest cell. */
  const placeAt = (x: number, y: number): Place & { overHead: boolean; overRowHead: boolean } => {
    const { sheet, cellWidth, headHeight, scroll } = now.current
    const rect = scroll.box.current!.getBoundingClientRect()
    const row = Math.floor((y - rect.top - headHeight + scroll.top) / ROW_HEIGHT)
    const column = Math.floor((x - rect.left - HEAD_WIDTH + scroll.left) / cellWidth)
    return {
      row: Math.max(0, Math.min(sheet.gridRows - 1, row)),
      column: Math.max(0, Math.min(sheet.table.columns.length - 1, column)),
      overHead: y - rect.top < headHeight,
      overRowHead: x - rect.left < HEAD_WIDTH,
    }
  }

  const selectWith = (kind: Drag, place: Place, extend: boolean) => {
    const { sheet } = now.current
    const { anchor } = sheet.selection
    const lastRow = Math.max(0, sheet.shownRows - 1)
    const lastColumn = sheet.table.columns.length - 1
    if (kind === 'cells') sheet.select({ anchor: extend ? anchor : { row: place.row, column: place.column }, focus: { row: place.row, column: place.column } })
    if (kind === 'columns') sheet.select({ anchor: { row: lastRow, column: extend ? anchor.column : place.column }, focus: { row: 0, column: place.column } })
    if (kind === 'rows') sheet.select({ anchor: { row: extend ? anchor.row : place.row, column: lastColumn }, focus: { row: place.row, column: 0 } })
  }

  const onMouseDown = (event: ReactMouseEvent) => {
    if (event.button !== 0) return
    event.preventDefault() // No text selection. The focus moves here by itself, which also ends an open edit.
    const { sheet, scroll } = now.current
    scroll.box.current?.focus({ preventScroll: true })
    pointer.current = { x: event.clientX, y: event.clientY }
    if ((event.target as HTMLElement).dataset.fill !== undefined) return setDrag('fill')
    const place = placeAt(event.clientX, event.clientY)
    if (place.overHead && place.overRowHead) {
      return sheet.select({ anchor: { row: Math.max(0, sheet.shownRows - 1), column: sheet.table.columns.length - 1 }, focus: { row: 0, column: 0 } })
    }
    const kind = place.overHead ? 'columns' : place.overRowHead ? 'rows' : 'cells'
    selectWith(kind, place, event.shiftKey)
    setDrag(kind)
  }

  useEffect(() => {
    if (!drag) return
    const follow = () => {
      const place = placeAt(pointer.current.x, pointer.current.y)
      if (drag === 'fill') setFillRow(place.row)
      else selectWith(drag, place, true)
    }
    const move = (event: MouseEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY }
      follow()
    }
    const stop = () => {
      setDrag(null)
      setFillRow(null)
      if (drag === 'fill') void now.current.actions.fillTo(placeAt(pointer.current.x, pointer.current.y).row)
    }
    // While the mouse is held above or below the table, it scrolls on.
    const timer = window.setInterval(() => {
      const { headHeight, scroll } = now.current
      const rect = scroll.box.current!.getBoundingClientRect()
      const above = pointer.current.y - rect.top - headHeight
      const below = pointer.current.y - rect.bottom
      if (drag === 'columns' || (above >= 0 && below <= 0)) return
      scroll.scrollTo(scroll.top + (above < 0 ? above : below))
      follow()
    }, 40)
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', stop)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', stop)
    }
  }, [drag])

  const onDoubleClick = (event: ReactMouseEvent) => {
    const place = placeAt(event.clientX, event.clientY)
    if (!place.overHead && !place.overRowHead) now.current.startEdit({ row: place.row, column: place.column })
  }

  const onContextMenu = (event: ReactMouseEvent) => {
    event.preventDefault()
    const { sheet, scroll, onMenu } = now.current
    const place = placeAt(event.clientX, event.clientY)
    const { top, bottom, left, right } = areaOf(sheet.selection)
    const inside = (place.overHead || (place.row >= top && place.row <= bottom)) && (place.overRowHead || (place.column >= left && place.column <= right))
    scroll.box.current?.focus({ preventScroll: true })
    if (!inside) selectWith(place.overHead ? 'columns' : place.overRowHead ? 'rows' : 'cells', place, false)
    onMenu(event.clientX, event.clientY)
  }

  return { onMouseDown, onDoubleClick, onContextMenu, fillRow }
}
