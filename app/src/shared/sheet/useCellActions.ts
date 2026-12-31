import { useState } from 'react'
import { useApp } from '../app.ts'
import { askApp, askEngine, type Block, type CellPlace, type Column } from '../engine.ts'
import { many, whole } from '../text.ts'
import { areaOf, type Area } from './sheet.ts'
import type { SheetState } from './useSheetState.ts'

/** The same limit as in the engine */
const MOST_EXCLUDED = 10_000
/** The engine reads this many rows at once. */
const MOST_ROWS = 2000

/** Selected cells that wait for a reason */
export interface ToExclude {
  cells: CellPlace[]
  columns: Column[]
}

/** What can be done with the selected cells. The menus, the keys and the mouse all use these. */
export function useCellActions(sheet: SheetState) {
  const { say, attempt } = useApp()
  const { table, shownRows, selection, select, change } = sheet
  const area = areaOf(selection)
  const [toExclude, setToExclude] = useState<ToExclude | null>(null)

  /** The selected cells without the empty rows at the end */
  const block = (): Omit<Block, 'table'> => ({
    start: Math.min(area.top, shownRows),
    count: Math.max(0, Math.min(area.bottom, shownRows - 1) - area.top + 1),
    columns: table.columns.slice(area.left, area.right + 1).map((column) => column.id),
  })

  const copy = async () => {
    const values = block()
    if (!values.count) return false
    const done = await attempt(() => askApp('copyCells', { table: table.id, ...values }))
    if (done) say(done.rows * done.columns === 1 ? 'Copied.' : `Copied ${many(done.rows, 'row')} and ${many(done.columns, 'column')}. You can paste them into Excel.`)
    return done !== undefined
  }
  const clear = async () => {
    const values = block()
    if (values.count) await change('clear_cells', values)
  }

  /** The selected numbers with their row IDs, which stay the same when the sheet is sorted or filtered. */
  const numbers = async (): Promise<ToExclude | null> => {
    const { start, count } = block()
    const columns = table.columns.slice(area.left, area.right + 1).filter((column) => column.kind === 'number')
    if (!count || !columns.length) {
      say('Choose cells with numbers first.')
      return null
    }
    if (count * columns.length > MOST_EXCLUDED) {
      say(`Choose at most ${whole(MOST_EXCLUDED)} cells. For more, use a filter, or give an analysis a range.`)
      return null
    }
    const starts = Array.from({ length: Math.ceil(count / MOST_ROWS) }, (_, part) => start + part * MOST_ROWS)
    const rows = await attempt(() => Promise.all(starts.map((from) => askEngine('read_rows', { table: table.id, start: from, count: Math.min(MOST_ROWS, start + count - from), columns: [columns[0].id] }))))
    return rows ? { columns, cells: rows.flatMap((part) => part.row_id).flatMap((row) => columns.map((column) => ({ row, column: column.id }))) } : null
  }

  return {
    /** Opens the window that asks for a reason. */
    askExclude: async () => setToExclude(await numbers()),
    toExclude,
    stopExclude: () => setToExclude(null),
    exclude: (cells: CellPlace[], reason: string) => change('exclude_values', { cells, reason }),
    putBack: async () => {
      const chosen = await numbers()
      if (chosen && (await change('put_back_values', { cells: chosen.cells }))) say(chosen.cells.length === 1 ? 'The value is back in every graph and analysis.' : 'These values are back in every graph and analysis.')
    },
    copy: async () => void (await copy()),
    cut: async () => {
      if (await copy()) await clear()
    },
    clear,
    paste: async (text: string) => {
      if (text) await change('paste', { row: area.top, column: table.columns[area.left].id, text })
    },
    /** Copies the first selected row down, or the row above if only one row is selected. */
    fillDown: async () => {
      const { columns } = block()
      if (area.top !== area.bottom) await change('fill', { columns, from: area.top, from_count: 1, start: area.top + 1, count: area.bottom - area.top })
      else if (area.top > 0) await change('fill', { columns, from: area.top - 1, from_count: 1, start: area.top, count: 1 })
    },
    /** Continues the selected cells down or up to this row, after the corner of the selection was dragged. */
    fillTo: async (row: number) => {
      const { columns } = block()
      const target: Area = { ...area, top: Math.min(area.top, row), bottom: Math.max(area.bottom, row) }
      const start = row > area.bottom ? area.bottom + 1 : row
      const count = row > area.bottom ? row - area.bottom : area.top - row
      if (count <= 0) return
      if (await change('fill', { columns, from: area.top, from_count: area.bottom - area.top + 1, start, count })) {
        select({ anchor: { row: target.bottom, column: target.right }, focus: { row: target.top, column: target.left } })
      }
    },
  }
}

export type CellActions = ReturnType<typeof useCellActions>
