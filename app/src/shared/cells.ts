import type { Cell, Column, Role } from './engine.ts'

const ROLE_SHORT: Record<Role, string> = { X: 'X', Y: 'Y', 'Y error': 'yEr±', Label: 'L' }

/** “B(Y)”: the letter and the role, as above each column. */
export const columnTag = (column: { letter: string; role: Role }) => `${column.letter}(${ROLE_SHORT[column.role]})`

/** At most 7 significant digits. The engine keeps all of them. */
export function formatNumber(value: number): string {
  return String(Number(value.toPrecision(7)) || 0)
}

/** The engine sends 2026-12-31T00:00:00.000000. Parts that are zero are left out. */
export function formatDate(value: string): string {
  return value.replace('T', ' ').replace(/\.0+$/, '').replace(/:00$/, '').replace(/ 00:00$/, '')
}

/** A cell as it is shown. `decimals` is the user's choice, or -1. */
export function formatCell(value: Cell, column: Pick<Column, 'kind' | 'decimals'>): string {
  if (value === null) return ''
  if (typeof value === 'number') return column.decimals < 0 ? formatNumber(value) : value.toFixed(column.decimals).replace(/^-(0\.?0*)$/, '$1')
  return column.kind === 'date' ? formatDate(value) : value
}

/** A cell as it is edited, with every digit. */
export function editText(value: Cell, column: Pick<Column, 'kind'>): string {
  return value === null ? '' : typeof value === 'number' ? String(value) : column.kind === 'date' ? formatDate(value) : value
}
