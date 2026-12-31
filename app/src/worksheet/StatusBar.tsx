import { useEffect, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { formatNumber } from '../shared/cells.ts'
import { askEngine, type Statistics } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import { many, whole } from '../shared/text.ts'
import { areaOf } from './sheet.ts'
import type { SheetState } from './useSheetState.ts'

/** The size of the sheet, the statistics of the selected cells, and whether everything is saved. */
export function StatusBar({ sheet }: { sheet: SheetState }) {
  const { saveFailed } = useApp()
  const { table, project, waiting } = sheet
  const numbers = useSelectionStatistics(sheet)
  return (
    <footer className="status-bar">
      <span className={waiting ? 'sheet-state busy' : 'sheet-state'}>{waiting ? 'Working…' : 'Ready'}</span>
      <span className="cut">{table.name} · {many(table.rows, 'row')} × {many(table.columns.length, 'column')}</span>
      <span className="sheet-space" />
      {numbers && (
        <>
          <span>Count <strong>{whole(numbers.count)}</strong></span>
          {numbers.mixed_units && <span>No average: <strong>the columns have different units</strong></span>}
          {(['mean', 'sd', 'min', 'max'] as const).map((key) => numbers[key] !== null && <span key={key}>{NAMES[key]} <strong>{formatNumber(numbers[key])}</strong></span>)}
        </>
      )}
      <span className={saveFailed ? 'sheet-saved failed' : 'sheet-saved'}>
        <Icon name={saveFailed ? 'warn' : 'okay'} size={14} />
        {saveFailed ? 'Not saved' : project.saved ? 'Saved on this computer' : 'Saving…'}
      </span>
    </footer>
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
