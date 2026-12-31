import { newAnalysis } from '../analysisKinds.ts'
import { ExcludeDialog } from '../ExcludeDialog.tsx'
import { many, whole } from '../text.ts'
import type { CellActions, ToExclude } from './useCellActions.ts'
import type { SheetState } from './useSheetState.ts'

/** The window that asks why the selected cells should not be used. */
export function ExcludeCells({ sheet: { table }, actions, toExclude: { cells, columns } }: { sheet: SheetState; actions: CellActions; toExclude: ToExclude }) {
  const [column] = columns
  const one = cells.length === 1
  const where = columns.length === 1 ? `${table.name}, column ${column.letter} · ${column.name}` : `${table.name}, columns ${column.letter} to ${columns.at(-1)!.letter}`
  return (
    <ExcludeDialog
      title={one ? 'Exclude this value?' : `Exclude ${many(cells.length, 'cell')}?`}
      text={one ? `${where}, row ${whole(cells[0].row)}` : where}
      compare={columns.length === 1 ? { name: column.name || `Column ${column.letter}`, analysis: newAnalysis('statistics', { table: table.id, ys: [column.id] }), key: column.id, cells } : null}
      onExclude={(reason) => actions.exclude(cells, reason)}
      onClose={actions.stopExclude}
    />
  )
}
