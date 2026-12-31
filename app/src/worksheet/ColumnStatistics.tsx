import { formatNumber } from '../shared/cells.ts'
import { askEngine } from '../shared/engine.ts'
import { whole } from '../shared/text.ts'
import './panels.css'
import { useSheet } from '../shared/sheet/sheet.ts'
import { useColumnQuery } from '../shared/sheet/useColumnQuery.ts'

const loadStatistics = (table: string, column: string, signal: AbortSignal) =>
  askEngine('column_statistics', { table, column }, { signal })

function statValue(value: number | null): string {
  return value === null ? '–' : formatNumber(value)
}

/** Summary statistics for the selected column, calculated by the engine. */
export function ColumnStatistics() {
  const { table, column } = useSheet()
  const { ready, value: stats } = useColumnQuery(table, column.id, loadStatistics)

  if (!ready) return <p className="sheet-note">…</p>
  if (!stats) return <p className="sheet-note">–</p>

  const hasNumbers = stats.mean !== null || stats.min !== null || stats.max !== null
  const rows: [string, string][] = hasNumbers
    ? [
        ['N', whole(stats.count)],
        ['Mean', statValue(stats.mean)],
        ['Std. dev.', statValue(stats.sd)],
        ['Minimum', statValue(stats.min)],
        ['Maximum', statValue(stats.max)],
      ]
    : [['N', whole(stats.count)]]

  return (
    <div className="rows">
      {rows.map(([label, text]) => (
        <div className="row" key={label}>
          <span>{label}</span>
          <span className="value">{text}</span>
        </div>
      ))}
    </div>
  )
}
