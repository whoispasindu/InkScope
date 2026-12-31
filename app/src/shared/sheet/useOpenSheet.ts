import { useCallback } from 'react'
import { useApp } from '../app.ts'
import type { Table } from '../engine.ts'
import { wholeColumn } from './sheet.ts'

/** Opens a sheet on the worksheet page. With `column`, also selects that column by its place. */
export function useOpenSheet() {
  const { show, setOpenSheet, setSelections } = useApp()
  return useCallback(
    (table: Table, column?: number) => {
      setOpenSheet(table.id)
      if (column !== undefined) setSelections((now) => ({ ...now, [table.id]: wholeColumn(column, table.view?.rows ?? table.rows) }))
      show('worksheet')
    },
    [show, setOpenSheet, setSelections],
  )
}
