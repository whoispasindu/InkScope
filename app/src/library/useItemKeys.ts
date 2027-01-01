import type { KeyboardEvent, MouseEvent, RefObject } from 'react'
import type { LibraryItem } from '../shared/library/libraryEngine.ts'
import type { LibraryGroup } from '../shared/library/libraryView.ts'
import { isCommand } from '../shared/text.ts'
import { HEADER_HEIGHT, ROW_HEIGHT } from './libraryList.ts'

interface ItemKeysOptions {
  gridRef: RefObject<HTMLDivElement | null>
  rows: readonly LibraryItem[]
  pickedIds: readonly string[]
  pickedItems: readonly LibraryItem[]
  group: LibraryGroup
  setPicked: (ids: string[]) => void
  openEditItem: (item: LibraryItem) => void
  moveToTrash: (items: LibraryItem[]) => void
}

function selectRange(rows: readonly LibraryItem[], pickedIds: readonly string[], targetIndex: number): string[] {
  const anchor = pickedIds.length ? rows.findIndex((row) => row.id === pickedIds[0]) : -1
  if (anchor < 0) return [rows[targetIndex].id]
  if (anchor <= targetIndex) return rows.slice(anchor, targetIndex + 1).map((row) => row.id)
  return rows.slice(targetIndex, anchor + 1).reverse().map((row) => row.id)
}

/** Scrolls the virtualized grid just enough to keep the row at `index` in view below the sticky header. */
export function scrollRowIntoView(grid: HTMLDivElement | null, index: number) {
  if (!grid || index < 0) return
  const top = index * ROW_HEIGHT
  const bottom = top + ROW_HEIGHT
  const visible = Math.max(ROW_HEIGHT, grid.clientHeight - HEADER_HEIGHT)
  if (top < grid.scrollTop) grid.scrollTop = top
  else if (bottom > grid.scrollTop + visible) grid.scrollTop = bottom - visible
}

/** Handles click selection and keyboard navigation for the virtualized references grid. */
export function useItemKeys({ gridRef, rows, pickedIds, pickedItems, group, setPicked, openEditItem, moveToTrash }: ItemKeysOptions) {
  const onRowClick = (item: LibraryItem, index: number, event: MouseEvent) => {
    gridRef.current?.focus({ preventScroll: true })
    if (isCommand(event)) {
      const next = pickedIds.includes(item.id) ? pickedIds.filter((id) => id !== item.id) : [...pickedIds, item.id]
      setPicked(next)
      return
    }
    if (event.shiftKey && pickedIds.length) {
      setPicked(selectRange(rows, pickedIds, index))
      return
    }
    setPicked([item.id])
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const onHeaderButton = (event.target as HTMLElement).closest('button') !== null
    if (isCommand(event) && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      setPicked(rows.map((row) => row.id))
      return
    }
    if (onHeaderButton) return
    if (event.key === 'Enter' && pickedItems.length === 1) {
      event.preventDefault()
      openEditItem(pickedItems[0])
      return
    }
    if (event.key === 'Delete' && pickedItems.length > 0 && group !== 'trash') {
      event.preventDefault()
      moveToTrash([...pickedItems])
      return
    }
    if (!rows.length) return
    const lastId = pickedIds.at(-1)
    const at = lastId ? rows.findIndex((row) => row.id === lastId) : -1
    const pageRows = Math.max(1, Math.floor(((gridRef.current?.clientHeight ?? 300) - HEADER_HEIGHT) / ROW_HEIGHT))
    let next: number | null = null
    if (event.key === 'ArrowDown') next = Math.min(rows.length - 1, at + 1)
    else if (event.key === 'ArrowUp') next = Math.max(0, at < 0 ? rows.length - 1 : at - 1)
    else if (event.key === 'PageDown') next = Math.min(rows.length - 1, (at < 0 ? 0 : at) + pageRows)
    else if (event.key === 'PageUp') next = Math.max(0, (at < 0 ? rows.length - 1 : at) - pageRows)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = rows.length - 1
    if (next === null) return

    event.preventDefault()
    if (event.shiftKey) {
      const base = pickedIds.length ? pickedIds : at >= 0 ? [rows[at].id] : [rows[next].id]
      setPicked(selectRange(rows, base, next))
    } else {
      setPicked([rows[next].id])
    }
    scrollRowIntoView(gridRef.current, next)
  }

  return { onRowClick, onKeyDown }
}
