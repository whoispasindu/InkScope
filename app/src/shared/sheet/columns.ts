import { columnTag } from '../shared/cells.ts'
import type { Column } from '../shared/engine.ts'
import { keys, whole } from '../shared/text.ts'

/** Longer lists would make the page slow. The search finds the other columns. */
export const MAX_LISTED_COLUMNS = 300

/** “B(Y) · Stress” */
export function columnLabel(column: Pick<Column, 'letter' | 'role' | 'name'>): string {
  const tag = columnTag(column)
  return column.name ? `${tag} · ${column.name}` : tag
}

export function moreColumnsText(extra: number): string {
  return `And ${whole(extra)} more. Press ${keys('Ctrl+K')} to find one.`
}

const Y_COLORS = ['var(--data-1)', 'var(--data-2)', 'var(--data-3)', 'var(--data-5)'] as const

/** Returns the CSS color variable for a column: purple for formulas, data colors by Y position. */
export function columnColor(columns: Column[], index: number): string {
  const col = columns[index]
  if (!col) return Y_COLORS[0]
  if (col.formula) return 'var(--data-4)'
  if (col.role === 'Y') {
    let order = 0
    for (let i = 0; i < index; i++) {
      if (columns[i].role === 'Y' && !columns[i].formula) order++
    }
    return Y_COLORS[order % Y_COLORS.length]
  }
  if (col.role === 'X') {
    for (let i = index + 1; i < columns.length; i++) {
      if (columns[i].role === 'Y') return columnColor(columns, i)
    }
    return Y_COLORS[0]
  }
  for (let i = index - 1; i >= 0; i--) {
    if (columns[i].role === 'Y') return columnColor(columns, i)
  }
  return Y_COLORS[0]
}
