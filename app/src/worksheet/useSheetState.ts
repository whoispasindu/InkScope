import { useCallback, useMemo, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { askEngine, type Project, type Requests } from '../shared/engine.ts'
import type { Selection, Sheet } from './sheet.ts'

/** Empty rows below the data, where new values can be typed */
const EMPTY_ROWS = 5
/** B1, because the first column is mostly X and the second one has a curve to show */
const FIRST_CELL: Selection = { anchor: { row: 0, column: 1 }, focus: { row: 0, column: 1 } }

export interface SheetState extends Sheet {
  /** The rows to draw, with the empty ones at the end */
  gridRows: number
  /** Changes that are not answered yet */
  waiting: number
  /** Changes one cell. Nothing happens if the text is still the same. `before` is null if it is not known. */
  typeCell: (row: number, column: string, text: string, before: string | null) => Promise<boolean>
}

/** Keeps the open sheet and the selection, and sends changes to the engine. The project must have a table. */
export function useSheetState(project: Project): SheetState {
  const { setProject, openSheet, setOpenSheet, attempt, say } = useApp()
  const [selections, setSelections] = useState<Record<string, Selection>>({})
  const [waiting, setWaiting] = useState(0)

  const table = project.tables.find((item) => item.id === openSheet) ?? project.tables[0]
  const shownRows = table.view?.rows ?? table.rows
  const gridRows = table.view ? shownRows : shownRows + EMPTY_ROWS

  /** A place can be gone after an undo or a filter. */
  const selection = useMemo(() => {
    const { anchor, focus } = selections[table.id] ?? FIRST_CELL
    const inside = (place: Selection['focus']) => ({ row: Math.min(place.row, gridRows - 1), column: Math.min(place.column, table.columns.length - 1) })
    return { anchor: inside(anchor), focus: inside(focus) }
  }, [selections, table.id, table.columns.length, gridRows])

  const selectIn = useCallback((id: string, next: Selection) => setSelections((now) => ({ ...now, [id]: next })), [])
  const select = useCallback((next: Selection) => selectIn(table.id, next), [selectIn, table.id])

  const wholeColumn = (index: number, rows: number): Selection => ({ anchor: { row: Math.max(0, rows - 1), column: index }, focus: { row: 0, column: index } })
  const openTable = (id: string, column?: number) => {
    const target = project.tables.find((item) => item.id === id)
    if (!target) return
    setOpenSheet(id)
    if (column !== undefined) selectIn(id, wholeColumn(column, target.view?.rows ?? target.rows))
  }

  const ask = async <K extends keyof Requests>(operation: K, values: Requests[K][0]) => {
    setWaiting((now) => now + 1)
    const answer = await attempt(() => askEngine(operation, values))
    setWaiting((now) => now - 1)
    return answer
  }
  const change: Sheet['change'] = async (operation, values) => {
    const answer = await ask(operation, { ...values, table: table.id } as Requests[typeof operation][0])
    if (!answer) return false
    setProject(answer.project)
    if (answer.note) say(answer.note)
    return true
  }
  const go = async (way: 'undo' | 'redo') => {
    const answer = await ask(way, {})
    if (!answer) return
    setProject(answer.project)
    if (answer.table) setOpenSheet(answer.table)
  }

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
    undo: () => go('undo'),
    redo: () => go('redo'),
    waiting,
    typeCell: async (row, column, text, before) => text === before || change('set_cell', { row, column, text }),
  }
}
