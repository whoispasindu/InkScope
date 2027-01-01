import { useApp } from '../app.ts'
import { askEngine, type Table } from '../engine.ts'
import { useOpenSheet } from './useOpenSheet.ts'

/** Opens a sheet on the worksheet page with one cell selected. `row` is a row ID. */
export function useShowCell() {
  const { attempt, say, setSelections } = useApp()
  const openSheet = useOpenSheet()
  return async (table: Table, place?: { row: number; column: string }) => {
    const column = table.columns.findIndex((item) => item.id === place?.column)
    const row = place && column >= 0 ? await attempt(() => askEngine('find_row', { table: table.id, row_id: place.row })) : undefined
    if (typeof row === 'number') setSelections((now) => ({ ...now, [table.id]: { anchor: { row, column }, focus: { row, column } } }))
    openSheet(table)
    if (row === null) say('A filter hides this row in the sheet.')
  }
}
