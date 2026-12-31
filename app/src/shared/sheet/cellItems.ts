import type { MenuItem } from '../controls.tsx'
import { askApp } from '../engine.ts'
import { keys } from '../text.ts'
import type { CellActions } from './useCellActions.ts'
import type { SheetState } from './useSheetState.ts'

/** What can be done with the selected cells: for the Edit menu, and for the right mouse button. */
export function cellItems({ table }: SheetState, actions: CellActions): MenuItem[] {
  const paste = () => {
    document.querySelector<HTMLElement>('.sheet-grid')?.focus()
    void askApp('pasteHere')
  }
  return [
    { text: 'Cut', keys: keys('Ctrl+X'), run: () => void actions.cut() },
    { text: 'Copy', keys: keys('Ctrl+C'), run: () => void actions.copy() },
    { text: 'Paste', keys: keys('Ctrl+V'), run: paste },
    { text: 'Fill down', keys: keys('Ctrl+D'), run: () => void actions.fillDown() },
    { text: 'Clear cells', keys: 'Delete', run: () => void actions.clear() },
    { text: 'Exclude from calculations…', run: () => void actions.askExclude() },
    { text: 'Put back excluded values', off: !table.excluded, run: () => void actions.putBack() },
  ]
}
