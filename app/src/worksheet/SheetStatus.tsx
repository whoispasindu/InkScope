import { useEffect, useState } from 'react'
import { formatNumber } from '../shared/cells.ts'
import { askEngine, type Statistics } from '../shared/engine.ts'
import { many, whole } from '../shared/text.ts'
import { areaOf } from '../shared/sheet/sheet.ts'
import type { SheetState } from '../shared/sheet/useSheetState.ts'

/** The size of the sheet and the statistics of the selected cells, for the line at the bottom. */
export function SheetStatus({ sheet }: { sheet: SheetState }) {
  const { table } = sheet
  const numbers = useSelectionStatistics(sheet)
  return (
    <>
      <span className="cut">{table.name} · {many(table.rows, 'row')} × {many(table.columns.length, 'column')}</span>
      <span className="project-space" />
      {numbers && (
        <>
          <span>Count <strong>{whole(numbers.count)}</strong></span>
          {numbers.mixed_units && <span>No average: <strong>the columns have different units</strong></span>}
          {(['mean', 'sd', 'min', 'max'] as const).map((key) => numbers[key] !== null && <span key={key}>{NAMES[key]} <strong>{formatNumber(numbers[key])}</strong></span>)}
        </>
      )}
    </>
  )
}

const NAMES = { mean: 'Mean', sd: 'SD', min: 'Smallest', max: 'Largest' }

/** The engine works them out a moment after the selection stops changing. */
function useSelectionStatistics({ table, selection, shownRows }: SheetState): Statistics | null {
  const { top, bottom, left, right } = areaOf(selection)
  const count = Math.min(bottom, shownRows - 1) - top + 1
  const wanted = count > 0 && (count > 1 || right > left)
  const [found, setFound] = useState<Statistics | null>(null)
  useEffect(() => {
    if (!wanted) return
    const stop = new AbortController()
    const columns = table.columns.slice(left, right + 1).map((column) => column.id)
    const timer = window.setTimeout(() => {
      askEngine('statistics', { table: table.id, start: top, count, columns }, { signal: stop.signal }).then(
        (answer) => stop.signal.aborted || setFound(answer),
        () => stop.signal.aborted || setFound(null), // The table itself shows what is wrong with the file.
      )
    }, 60)
    return () => {
      window.clearTimeout(timer)
      stop.abort()
    }
  }, [wanted, table, top, count, left, right])
  return wanted ? found : null
}
