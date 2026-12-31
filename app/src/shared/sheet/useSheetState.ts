import { useCallback, useMemo } from 'react'
import { useApp } from '../app.ts'
import type { Project, Requests } from '../engine.ts'
import { wholeColumn, type Selection, type Sheet } from './sheet.ts'
import { useOpenSheet } from './useOpenSheet.ts'

/** Empty rows below the data, where new values can be typed */
const EMPTY_ROWS = 5
/** B1, because the first column is mostly X and the second one has a curve to show */
const FIRST_CELL: Selection = { anchor: { row: 0, column: 1 }, focus: { row: 0, column: 1 } }

export interface SheetState extends Sheet {
  /** The rows to draw, with the empty ones at the end */
  gridRows: number
  /** Changes one cell. Nothing happens if the text is still the same. `before` is null if it is not known. */
  typeCell: (row: number, column: string, text: string, before: string | null) => Promise<boolean>
}

/** The open sheet, or the one with `tableId`, with its selection and its changes. The project must have a table. */
export function useSheetState(project: Project, tableId?: string): SheetState {
  const { openSheet, selections, setSelections, change: send } = useApp()

  const table = project.tables.find((item) => item.id === (tableId ?? openSheet)) ?? project.tables[0]
  const shownRows = table.view?.rows ?? table.rows
  const gridRows = table.view ? shownRows : shownRows + EMPTY_ROWS

  /** A place can be gone after an undo or a filter. */
  const selection = useMemo(() => {
    const { anchor, focus } = selections[table.id] ?? FIRST_CELL
    const inside = (place: Selection['focus']) => ({ row: Math.min(place.row, gridRows - 1), column: Math.min(place.column, table.columns.length - 1) })
    return { anchor: inside(anchor), focus: inside(focus) }
  }, [selections, table.id, table.columns.length, gridRows])

  const select = useCallback((next: Selection) => setSelections((now) => ({ ...now, [table.id]: next })), [setSelections, table.id])

  const openSheetPage = useOpenSheet()
  const openTable = (id: string, column?: number) => {
    const target = project.tables.find((item) => item.id === id)
    if (target) openSheetPage(target, column)
  }

  const change: Sheet['change'] = async (operation, values) => (await send(operation, { ...values, table: table.id } as Requests[typeof operation][0])) !== undefined

  return {
    project,
    table,
    shownRows,
    gridRows,
    selection,
    select,
    column: table.columns[selection.focus.column],
    pickColumn: (index) => select(wholeColumn(index, shownRows)),
    openTable,
    change,
    setView: async (sort, filter) => {
      const done = await change('set_view', { sort, filter })
      if (done) select({ anchor: { row: 0, column: selection.focus.column }, focus: { row: 0, column: selection.focus.column } })
      return done
    },
    typeCell: async (row, column, text, before) => text === before || change('set_cell', { row, column, text }),
  }
}
