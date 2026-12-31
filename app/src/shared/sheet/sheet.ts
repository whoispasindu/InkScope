import { createContext, useContext } from 'react'
import type { Changed, Column, Filter, Project, Requests, Sort, Table } from '../engine.ts'

/** A cell by its place on the screen: the first shown row and the first column are 0. */
export interface Place {
  row: number
  column: number
}

/** The selected rectangle goes from `anchor` to `focus`. The cell at `focus` is the active one. */
export interface Selection {
  anchor: Place
  focus: Place
}

export interface Area {
  top: number
  bottom: number
  left: number
  right: number
}

export const areaOf = ({ anchor, focus }: Selection): Area => ({
  top: Math.min(anchor.row, focus.row),
  bottom: Math.max(anchor.row, focus.row),
  left: Math.min(anchor.column, focus.column),
  right: Math.max(anchor.column, focus.column),
})

/** All rows of one column. The active cell is the first one. */
export const wholeColumn = (index: number, rows: number): Selection => ({ anchor: { row: Math.max(0, rows - 1), column: index }, focus: { row: 0, column: index } })

/** Requests that change a table and answer with the new project. */
type Change = { [K in keyof Requests]: Requests[K][1] extends Changed ? (Requests[K][0] extends { table: string } ? K : never) : never }[keyof Requests]

/** What every part of the worksheet screen can use. */
export interface Sheet {
  project: Project
  table: Table
  /** How many rows are shown. A filter makes this smaller than `table.rows`. */
  shownRows: number
  selection: Selection
  select: (selection: Selection) => void
  /** The column of the active cell */
  column: Column
  /** Selects a whole column by its place and scrolls to it. */
  pickColumn: (index: number) => void
  /** With `column`, also selects that column. */
  openTable: (id: string, column?: number) => void
  /** Changes the open table. An error or a note is shown to the user. Returns true if it worked. */
  change: <K extends Change>(operation: K, values: Omit<Requests[K][0], 'table'>) => Promise<boolean>
  setView: (sort: Sort | null, filter: Filter | null) => Promise<boolean>
}

export const SheetContext = createContext<Sheet | null>(null)

export function useSheet(): Sheet {
  const sheet = useContext(SheetContext)
  if (!sheet) throw new Error('This part is used outside the worksheet.')
  return sheet
}
