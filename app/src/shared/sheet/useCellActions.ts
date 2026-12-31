import { useApp } from '../shared/app.ts'
import { askApp, type Block } from '../shared/engine.ts'
import { many } from '../shared/text.ts'
import { areaOf, type Area } from './sheet.ts'
import type { SheetState } from './useSheetState.ts'

/** What can be done with the selected cells. The menus, the keys and the mouse all use these. */
export function useCellActions(sheet: SheetState) {
  const { say, attempt } = useApp()
  const { table, shownRows, selection, select, change } = sheet
  const area = areaOf(selection)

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

  return {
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
