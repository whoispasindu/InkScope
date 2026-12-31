import { Icon } from '../shared/Icon.tsx'
import type { CellStore } from '../shared/sheet/cellStore.ts'
import { Grid } from '../shared/sheet/Grid.tsx'
import { useCellActions } from '../shared/sheet/useCellActions.ts'
import { useOpenSheet } from '../shared/sheet/useOpenSheet.ts'
import type { SheetState } from '../shared/sheet/useSheetState.ts'
import { many } from '../shared/text.ts'

/** The table behind the graph. A cell selects its point, and an edit changes the graph at once. */
export function DataBelow({ sheet, store, onClose }: { sheet: SheetState; store: CellStore; onClose: () => void }) {
  const { table } = sheet
  const actions = useCellActions(sheet)
  const openSheet = useOpenSheet()
  return (
    <section className="graph-data" aria-label="Data behind this graph">
      <header>
        <Icon name="table" size={16} color="var(--icon-table)" />
        <strong className="cut">{table.name}</strong>
        <span className="cut">{many(table.rows, 'row')}. Click a cell to find its point.</span>
        <button className="graph-link" onClick={() => openSheet(table)}>Open worksheet</button>
        <button className="tool" title="Hide the data" aria-label="Hide the data" onClick={onClose}><Icon name="close" size={15} /></button>
      </header>
      <Grid key={table.id} sheet={sheet} store={store} actions={actions} labels={false} />
    </section>
  )
}
