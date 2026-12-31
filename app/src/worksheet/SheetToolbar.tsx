import { MenuButton } from '../shared/controls.tsx'
import { Icon } from '../shared/Icon.tsx'
import { FilterForm } from './FilterForm.tsx'
import { FormulaForm } from './FormulaForm.tsx'
import { PopForm } from './PopForm.tsx'
import { newColumnItems, sortItems } from './sheetMenus.ts'
import type { SheetState } from './useSheetState.ts'

export type OpenForm = 'filter' | 'formula' | null

interface SheetToolbarProps {
  sheet: SheetState
  labels: boolean
  onLabels: () => void
  form: OpenForm
  onForm: (form: OpenForm) => void
}

/** Everything that works on the open sheet: labels, sorting, filter, new columns and formulas. */
export function SheetToolbar({ sheet, labels, onLabels, form, onForm }: SheetToolbarProps) {
  const { table, column } = sheet
  const toggle = (name: OpenForm) => () => onForm(form === name ? null : name)
  const close = () => onForm(null)
  return (
    <div className="sheet-toolbar">
      <strong title={table.name}>
        <Icon name="sheets" color="var(--icon-table)" />
        <span className="cut">{table.name}</span>
      </strong>
      <span className="sheet-line" />
      <button className="tool" aria-pressed={labels} title="Show or hide the comment and formula rows" aria-label="Show or hide the comment and formula rows" onClick={onLabels}>
        <Icon name="labels" />
      </button>
      <span className="sheet-line" />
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
