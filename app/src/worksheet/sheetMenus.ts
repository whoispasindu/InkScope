import { areaOf } from '../shared/sheet/sheet.ts'
import type { SheetState } from '../shared/sheet/useSheetState.ts'

/** For the toolbar and for the Worksheet menu */
export function sortItems({ table, column, setView }: SheetState) {
  const words = { number: ['smallest first', 'largest first'], text: ['A to Z', 'Z to A'], date: ['oldest first', 'newest first'] }[column.kind]
  const by = (descending: boolean) => () => void setView({ column: column.id, descending }, table.view?.filter ?? null)
  return [
    { text: `Sort by ${column.letter}, ${words[0]}`, run: by(false) },
    { text: `Sort by ${column.letter}, ${words[1]}`, run: by(true) },
  ]
}

export function newColumnItems({ table, change, openTable }: SheetState) {
  const add = (kind: 'number' | 'text' | 'date') => async () => {
    if (await change('add_column', { name: '', kind, formula: '' })) openTable(table.id, table.columns.length)
  }
  return [
    { text: 'Add a column for numbers', run: add('number') },
    { text: 'Add a column for text', run: add('text') },
    { text: 'Add a column for dates', run: add('date') },
  ]
}

/** The selected Y columns with numbers, for a new graph. Empty lets the engine choose, also when only one cell is active. */
export function graphColumns({ table, selection }: SheetState): string[] {
  const { top, bottom, left, right } = areaOf(selection)
  if (top === bottom && left === right) return []
  return table.columns.slice(left, right + 1).filter((column) => column.kind === 'number' && column.role === 'Y').map((column) => column.id)
}
