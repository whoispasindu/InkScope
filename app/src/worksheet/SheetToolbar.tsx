import { analysisItems } from '../shared/analysisItems.tsx'
import { useApp } from '../shared/app.ts'
import { MenuButton } from '../shared/controls.tsx'
import { GRAPH_KINDS } from '../shared/graphKinds.ts'
import { Icon } from '../shared/Icon.tsx'
import { useStartAnalysis } from '../shared/useStartAnalysis.ts'
import { FilterForm } from './FilterForm.tsx'
import { FormulaForm } from './FormulaForm.tsx'
import { PopForm } from './PopForm.tsx'
import { graphColumns, newColumnItems, sortItems } from './sheetMenus.ts'
import type { SheetState } from '../shared/sheet/useSheetState.ts'

export type OpenForm = 'filter' | 'formula' | null

interface SheetToolbarProps {
  sheet: SheetState
  labels: boolean
  onLabels: () => void
  form: OpenForm
  onForm: (form: OpenForm) => void
}

/** Everything that works on the open sheet: labels, graphs, results, sorting, filter, new columns and formulas. */
export function SheetToolbar({ sheet, labels, onLabels, form, onForm }: SheetToolbarProps) {
  const { makeGraph } = useApp()
  const startAnalysis = useStartAnalysis()
  const { table, column } = sheet
  const toggle = (name: OpenForm) => () => onForm(form === name ? null : name)
  const close = () => onForm(null)
  return (
    <div className="sheet-toolbar">
      <strong title={table.name}>
        <Icon name="sheets" color="var(--icon-table)" />
        <span className="cut">{table.name}</span>
      </strong>
      <span className="project-line" />
      <button className="tool" aria-pressed={labels} title="Show or hide the comment and formula rows" aria-label="Show or hide the comment and formula rows" onClick={onLabels}>
        <Icon name="labels" />
      </button>
      <span className="project-line" />
      {GRAPH_KINDS.map(({ kind, name, icon, color }) => (
        <button key={kind} className="tool" title={`${name} graph`} aria-label={`${name} graph`} onClick={() => makeGraph({ table: table.id, ys: graphColumns(sheet), kind })}>
          <Icon name={icon} color={color} />
        </button>
      ))}
      <MenuButton className="tool" title="Calculate results" label="Calculate results" items={analysisItems((kind) => void startAnalysis(kind, table, graphColumns(sheet)))}>
        <Icon name="analysis" color="var(--icon-purple)" />
      </MenuButton>
      <span className="project-line" />
      <MenuButton title="Sort" label="Sort" items={sortItems(sheet)}>
        <Icon name="sort" />
        <span className="sheet-word">Sort</span>
      </MenuButton>
      <PopForm name="Filter" title="Filter" icon={<Icon name="filter" />} open={form === 'filter'} onToggle={toggle('filter')} onClose={close}>
        <FilterForm key={column.id} sheet={sheet} onDone={close} />
      </PopForm>
      <PopForm name="Formula" title="Add a formula column" icon={<i className="sheet-fx">ƒx</i>} open={form === 'formula'} onToggle={toggle('formula')} onClose={close}>
        <FormulaForm sheet={sheet} onDone={close} />
      </PopForm>
      <MenuButton title="Add an empty column" label="Add an empty column" items={newColumnItems(sheet)}>
        <Icon name="plus" />
        <span className="sheet-word">Column</span>
      </MenuButton>
    </div>
  )
}
