import { useState, type FormEvent } from 'react'
import { Select } from '../shared/controls.tsx'
import type { Filter, Kind } from '../shared/engine.ts'
import type { SheetState } from '../shared/sheet/useSheetState.ts'

const TESTS: Record<Kind, readonly (readonly [Filter['test'], string])[]> = {
  number: [['at_least', 'is at least'], ['at_most', 'is at most'], ['is', 'is exactly']],
  text: [['contains', 'contains'], ['is', 'is exactly']],
  date: [['at_least', 'is on or after'], ['at_most', 'is on or before']],
}
const EXAMPLES: Record<Kind, string> = { number: 'Value', text: 'Text', date: '2026-12-31' }

export function FilterForm({ sheet, onDone }: { sheet: SheetState; onDone: () => void }) {
  const { table, column, setView } = sheet
  const now = table.view?.filter?.column === column.id ? table.view.filter : null
  const [test, setTest] = useState(now?.test ?? TESTS[column.kind][0][0])
  const [value, setValue] = useState(now?.value ?? '')
  const sort = table.view?.sort ?? null
  const apply = async (event: FormEvent) => {
    event.preventDefault()
    if (await setView(sort, { column: column.id, test, value })) onDone()
  }
  return (
    <form onSubmit={(event) => void apply(event)}>
      <strong className="cut">Show rows where {column.letter} · {column.name}</strong>
      <div className="sheet-condition">
        <Select value={test} options={TESTS[column.kind]} label="Condition" onChange={setTest} />
        <input autoFocus aria-label="Value" placeholder={EXAMPLES[column.kind]} value={value} onChange={(event) => setValue(event.target.value)} />
      </div>
      <div className="sheet-buttons">
        <button type="submit" className="main">Apply filter</button>
        <button type="button" className="box" disabled={!table.view?.filter} onClick={() => void setView(sort, null).then(onDone)}>Show all rows</button>
      </div>
    </form>
  )
}
