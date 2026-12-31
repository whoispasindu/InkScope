import { askEngine, EngineProblem, type Cell, type RowBlock, type Table } from '../engine.ts'
import type { Area } from './sheet.ts'

const BLOCK_ROWS = 100
const BLOCK_COLUMNS = 16
const MOST_BLOCKS = 400

interface Block {
  /** The version of the table that this block belongs to. An old one is still shown until the new one arrives. */
  table: Table
  cells: RowBlock['cells']
  rowIds: number[]
  /** Values before an edit, by “row in this block:column” */
  before: Map<string, Cell>
  /** Why a value is not used, in the same way */
  excluded: Map<string, string>
}

export interface ShownCell {
  value: Cell
  edited: boolean
  before: Cell
  /** Why the value is not used. Empty if it is. */
  excluded: string
}

/**
 * Holds the cells near the visible part of the table. It asks the engine for one block at a time, the visible ones
 * first, so fast scrolling through millions of rows never makes a long queue.
 */
export class CellStore {
  #blocks = new Map<string, Block>()
  #table: Table | null = null
  #view = ''
  #wanted: string[] = []
  #running = false
  #failed: Table | null = null
  #version = 0
  #listeners = new Set<() => void>()
  #onProblem: (message: string) => void

  constructor(onProblem: (message: string) => void) {
    this.#onProblem = onProblem
  }

  readonly subscribe = (hear: () => void) => {
    this.#listeners.add(hear)
    return () => void this.#listeners.delete(hear)
  }
  readonly version = () => this.#version

  /** Tells the store what is visible. `active` is always loaded too, because the formula bar shows it. */
  want(table: Table, rows: number, visible: Area, active: { row: number; column: number }) {
    const view = JSON.stringify(table.view)
    if (table.id !== this.#table?.id || view !== this.#view) {
      this.#blocks.clear()
      this.#changed()
    }
    this.#table = table
    this.#view = view
    const keys = new Set<string>()
    const add = (area: Area) => {
      for (let row = Math.floor(Math.max(0, area.top) / BLOCK_ROWS); row * BLOCK_ROWS <= Math.min(area.bottom, rows - 1); row++) {
        for (let column = Math.floor(area.left / BLOCK_COLUMNS); column * BLOCK_COLUMNS <= Math.min(area.right, table.columns.length - 1); column++) keys.add(`${row}:${column}`)
      }
    }
    add(visible)
    add({ top: active.row, bottom: active.row, left: active.column, right: active.column })
    add({ ...visible, bottom: visible.bottom + BLOCK_ROWS })
    add({ ...visible, top: visible.top - BLOCK_ROWS })
    this.#wanted = [...keys]
    void this.#load()
  }

  cell(row: number, column: number): ShownCell | undefined {
    const block = this.#blockAt(row, column)
    const id = this.#table?.columns[column]?.id
    const at = row % BLOCK_ROWS
    if (!block || !id || !(id in block.cells) || at >= block.rowIds.length) return undefined
    const key = `${at}:${id}`
    return { value: block.cells[id][at], edited: block.before.has(key), before: block.before.get(key) ?? null, excluded: block.excluded.get(key) ?? '' }
  }

  /** The number of the row in the table, which stays the same after sorting. */
  rowId(row: number, column: number): number | undefined {
    return this.#blockAt(row, column)?.rowIds[row % BLOCK_ROWS]
  }

  #blockAt(row: number, column: number) {
    return this.#blocks.get(`${Math.floor(row / BLOCK_ROWS)}:${Math.floor(column / BLOCK_COLUMNS)}`)
  }

  #changed() {
    this.#version++
    for (const hear of this.#listeners) hear()
  }

  async #load() {
    if (this.#running) return
    this.#running = true
    try {
      for (;;) {
        const table = this.#table
        const key = this.#wanted.find((item) => this.#blocks.get(item)?.table !== table)
        if (!table || !key || this.#failed === table) return
        const view = this.#view
        const block = await this.#read(table, key)
        if (this.#table?.id === table.id && this.#view === view) {
          this.#blocks.delete(key)
          this.#blocks.set(key, block)
          this.#forgetFarBlocks()
          this.#changed()
        }
      }
    } catch (error) {
      this.#failed = this.#table // Ask again only after the table changed, not for ever.
      if (!(error instanceof EngineProblem && error.cancelled)) this.#onProblem(error instanceof Error ? error.message : String(error))
    } finally {
      this.#running = false
    }
  }

  async #read(table: Table, key: string): Promise<Block> {
    const [row, column] = key.split(':').map(Number)
    const columns = table.columns.slice(column * BLOCK_COLUMNS, (column + 1) * BLOCK_COLUMNS).map((item) => item.id)
    const answer = await askEngine('read_rows', { table: table.id, start: row * BLOCK_ROWS, count: BLOCK_ROWS, columns })
    return {
      table,
      cells: answer.cells,
      rowIds: answer.row_id,
      before: new Map(answer.edited.map((item) => [`${item.row}:${item.column}`, item.before])),
      excluded: new Map(answer.excluded.map((item) => [`${item.row}:${item.column}`, item.reason])),
    }
  }

  #forgetFarBlocks() {
    for (const key of this.#blocks.keys()) {
      if (this.#blocks.size <= MOST_BLOCKS) return
      if (!this.#wanted.includes(key)) this.#blocks.delete(key)
    }
  }
}
