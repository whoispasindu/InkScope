import type { FigureSettings, PageStyle } from '../shared/engine.ts'
import { round2 } from '../shared/figure/units.ts'

/** One of the six multi-graph page layouts. */
export type LayoutId = FigureSettings['layout']

/** Grid dimensions and panel positions for a page layout. */
export interface LayoutInfo {
  id: LayoutId
  name: string
  columns: number
  rows: number
  /** Each panel as [column, row, columnSpan] */
  slots: readonly (readonly [number, number, number])[]
}

/** The six page layouts, in the order shown in the panel and below the page. */
export const LAYOUTS: Record<LayoutId, LayoutInfo> = {
  two: { id: 'two', name: 'Side by side', columns: 2, rows: 1, slots: [[0, 0, 1], [1, 0, 1]] },
  stack: { id: 'stack', name: 'One above the other', columns: 1, rows: 2, slots: [[0, 0, 1], [0, 1, 1]] },
  top: { id: 'top', name: 'Wide on top', columns: 2, rows: 2, slots: [[0, 0, 2], [0, 1, 1], [1, 1, 1]] },
  three: { id: 'three', name: 'Three in a row', columns: 3, rows: 1, slots: [[0, 0, 1], [1, 0, 1], [2, 0, 1]] },
  four: { id: 'four', name: 'Two by two', columns: 2, rows: 2, slots: [[0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]] },
  six: { id: 'six', name: 'Two by three', columns: 2, rows: 3, slots: [[0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1], [0, 2, 1], [1, 2, 1]] },
}

/** Order of the six layouts in the UI. */
export const LAYOUT_ORDER: readonly LayoutId[] = ['two', 'stack', 'top', 'three', 'four', 'six']

/** The size of the page until the engine has drawn it, in millimetres. */
export function expectedSize({ layout, width, panel_height, gap }: FigureSettings): { width: number; height: number } {
  const { rows } = LAYOUTS[layout]
  return { width, height: round2(panel_height * rows + gap * (rows - 1)) }
}

const LOWER = 'abcdef'
const UPPER = 'ABCDEF'

/** The panel letter without brackets, or its 1-based number when letters are off. */
export function bareTag(letters: PageStyle['letters'], index: number): string {
  if (letters === 'none') return String(index + 1)
  return (letters === 'A' ? UPPER : LOWER)[index] ?? String(index + 1)
}

/** The panel tag as printed on the page, or its 1-based number when letters are off. */
export function panelTag(letters: PageStyle['letters'], index: number): string {
  const bare = bareTag(letters, index)
  return letters === '(a)' ? `(${bare})` : bare
}
