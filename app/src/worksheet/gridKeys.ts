import { isCommand } from '../shared/text.ts'
import type { Place } from './sheet.ts'

interface Size {
  /** Rows to draw, with the empty ones */
  rows: number
  /** Rows with data */
  dataRows: number
  columns: number
  /** Rows that fit on the screen */
  page: number
}

/** Where a key moves the active cell, or null if the key does something else. */
export function moveWithKey(event: { key: string; ctrlKey: boolean; metaKey: boolean }, from: Place, size: Size): Place | null {
  const far = isCommand(event)
  const lastData = Math.max(0, size.dataRows - 1)
  const move = (row: number, column: number): Place => ({
    row: Math.max(0, Math.min(size.rows - 1, row)),
    column: Math.max(0, Math.min(size.columns - 1, column)),
  })
  switch (event.key) {
    case 'ArrowUp':
      return move(far ? 0 : from.row - 1, from.column)
    case 'ArrowDown':
      return move(far ? lastData : from.row + 1, from.column)
    case 'ArrowLeft':
      return move(from.row, far ? 0 : from.column - 1)
    case 'ArrowRight':
      return move(from.row, far ? size.columns - 1 : from.column + 1)
    case 'PageUp':
      return move(from.row - size.page, from.column)
    case 'PageDown':
      return move(from.row + size.page, from.column)
    case 'Home':
      return move(far ? 0 : from.row, 0)
    case 'End':
      return move(far ? lastData : from.row, size.columns - 1)
    default:
      return null
  }
}
