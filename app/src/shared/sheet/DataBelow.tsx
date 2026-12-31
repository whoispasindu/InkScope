import { Icon } from '../Icon.tsx'
import type { CellStore } from './cellStore.ts'
import { Grid } from './Grid.tsx'
import { useCellActions } from './useCellActions.ts'
import { useOpenSheet } from './useOpenSheet.ts'
import type { SheetState } from './useSheetState.ts'
import { many } from '../text.ts'
import './dataBelow.css'

/** The table behind the graph. A cell selects its point, and an edit changes the graph at once. */
export function DataBelow({ sheet, store, onClose }: { sheet: SheetState; store: CellStore; onClose: () => void }) {
  const { table } = sheet
  const actions = useCellActions(sheet)
  const openSheet = useOpenSheet()
  return (
    <section className="data-below" aria-label="Data behind this graph">
      <header>
        <Icon name="table" size={16} color="var(--icon-table)" />
        <strong className="cut">{table.name}</strong>
        <span className="cut">{many(table.rows, 'row')}. Click a cell to find its point.</span>
        <button className="data-link" onClick={() => openSheet(table)}>Open worksheet</button>
        <button className="tool" title="Hide the data" aria-label="Hide the data" onClick={onClose}><Icon name="close" size={15} /></button>
      </header>
      <Grid key={table.id} sheet={sheet} store={store} actions={actions} labels={false} />
    </section>
  )
}
