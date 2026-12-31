import { useState, useSyncExternalStore } from 'react'
import { editText } from '../shared/cells.ts'
import { Icon } from '../shared/Icon.tsx'
import { many, whole } from '../shared/text.ts'
import type { CellStore } from '../shared/sheet/cellStore.ts'
import { areaOf } from '../shared/sheet/sheet.ts'
import type { SheetState } from '../shared/sheet/useSheetState.ts'

const TESTS = { at_least: 'at least', at_most: 'at most', is: 'is', contains: 'contains' }

/** The name and the full value of the active cell, and what is sorted, filtered or edited. */
export function FormulaBar({ sheet, store }: { sheet: SheetState; store: CellStore }) {
  const { table, column, selection, shownRows } = sheet
  const { focus } = selection
  useSyncExternalStore(store.subscribe, store.version)
  const [draft, setDraft] = useState<{ at: string; text: string } | null>(null)

  const cell = focus.row < shownRows ? store.cell(focus.row, focus.column) : undefined
  const ready = cell !== undefined || focus.row >= shownRows
  const value = editText(cell?.value ?? null, column)
  const at = `${table.id}:${focus.row}:${column.id}`
  const typed = draft?.at === at ? draft.text : null
  const done = () => {
    if (typed !== null) void sheet.typeCell(focus.row, column.id, typed, value)
    setDraft(null)
  }

  return (
    <div className="sheet-bar">
      <span className="sheet-place cut">{placeName(sheet, store)}</span>
      <span className="sheet-fx" aria-hidden="true">ƒx</span>
      <input
        aria-label="Value of the active cell"
        spellCheck={false}
        value={typed ?? (column.formula ? `= ${column.formula}` : value)}
        readOnly={Boolean(column.formula) || !ready}
        onChange={(event) => setDraft({ at, text: event.target.value })}
        onBlur={done}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setDraft(null)
          if (event.key !== 'Enter') return
          done()
          const next = { row: Math.min(focus.row + 1, sheet.gridRows - 1), column: focus.column }
          sheet.select({ anchor: next, focus: next })
        }}
      />
      {table.view && (
        <button className="box sheet-view" title="Show all rows in their own order" onClick={() => void sheet.setView(null, null)}>
          <span className="cut">{viewText(sheet)}</span>
          <span aria-hidden="true">×</span>
        </button>
      )}
      {table.excluded > 0 && <span className="sheet-excluded" title="Gray values with a line through them. No calculation uses them."><Icon name="cross" size={14} />{whole(table.excluded)} excluded</span>}
      {table.edited > 0 && <span className="sheet-edited">{many(table.edited, 'edited cell')}</span>}
    </div>
  )
}

function placeName({ table, selection, shownRows }: SheetState, store: CellStore): string {
  const area = areaOf(selection)
  const letter = (index: number) => table.columns[index].letter
  const row = (at: number) => String((table.view && store.rowId(at, selection.focus.column)) || at + 1)
  const all = area.top === 0 && area.bottom >= shownRows - 1 && shownRows > 1
  if (all) return area.left === area.right ? `Column ${letter(area.left)}` : `${letter(area.left)}:${letter(area.right)}`
  if (area.top === area.bottom && area.left === area.right) return letter(area.left) + row(area.top)
  return `${letter(area.left)}${row(area.top)}:${letter(area.right)}${row(area.bottom)}`
}

function viewText({ table, shownRows }: SheetState): string {
  const letter = (id: string) => table.columns.find((column) => column.id === id)?.letter ?? ''
  const { sort, filter } = table.view!
  const parts = []
  if (filter) parts.push(`${letter(filter.column)} ${TESTS[filter.test]} ${filter.value}: ${whole(shownRows)} of ${many(table.rows, 'row')}`)
  if (sort) parts.push(`Sorted by ${letter(sort.column)}, ${sort.descending ? 'largest' : 'smallest'} first`)
  return parts.join(' · ')
}
