import { useMemo, useState } from 'react'
import { useApp } from '../app.ts'
import { askEngine, type Drawing } from '../engine.ts'
import type { CellStore } from '../sheet/cellStore.ts'
import type { Selection } from '../sheet/sheet.ts'
import type { SheetState } from '../sheet/useSheetState.ts'
import type { PointHit } from '../figure/hitTest.ts'
import type { GraphEditor } from './editor.ts'

/** A cell stays chosen when the drawing changes. A point without a row, such as a mean, is known by its place. */
type Chosen = { column: string; row: number } | { key: string; point: number; group?: boolean }

/** The point of a row. The curve of that very column comes first, then the selected curve, then any other one. */
function pointOfRow(drawing: Drawing, column: string, row: number, selected: string): PointHit | null {
  const order = drawing.curves.map((curve, index) => ({ curve, index, rank: curve.column === column ? 0 : curve.key === selected ? 1 : 2 })).toSorted((a, b) => a.rank - b.rank)
  for (const { curve, index } of order) {
    const point = curve.row_id.indexOf(row)
    if (point >= 0) return { curve: index, point }
    const excluded = curve.excluded.findIndex((item) => item.row === row)
    if (excluded >= 0) return { curve: index, point: excluded, excluded: true }
  }
  return null
}

function rowOfSelection(sheet: SheetState, store: CellStore, { anchor, focus }: Selection): Chosen | null {
  if (anchor.row !== focus.row || anchor.column !== focus.column || focus.row >= sheet.shownRows) return null
  const row = sheet.table.view ? store.rowId(focus.row, focus.column) : focus.row + 1
  return row === undefined ? null : { column: sheet.table.columns[focus.column].id, row }
}

/** The selected point. It is also the selected cell of the table, in both directions. `owner` is the graph or the panel it belongs to. */
export function usePoint(editor: GraphEditor, sheet: SheetState, store: CellStore, owner: string) {
  const { say, attempt } = useApp()
  const { drawing, curve, pickCurve } = editor
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [lastOwner, setLastOwner] = useState(owner)
  if (lastOwner !== owner) {
    setLastOwner(owner)
    setChosen(null)
  }

  const hit = useMemo<PointHit | null>(() => {
    if (!drawing || !chosen) return null
    if ('row' in chosen) return pointOfRow(drawing, chosen.column, chosen.row, curve?.key ?? '')
    const index = drawing.curves.findIndex((item) => item.key === chosen.key)
    const length = drawing.bars?.counts.length ?? (chosen.group ? drawing.curves[index]?.groups : drawing.curves[index]?.x)?.length ?? 0
    return index >= 0 && chosen.point < length ? { curve: index, point: chosen.point, ...(chosen.group && { group: true }) } : null
  }, [drawing, chosen, curve?.key])

  const pick = async (next: PointHit) => {
    const target = drawing?.curves[next.curve]
    if (!target) return
    pickCurve(target.key)
    if (next.group) return setChosen({ key: target.key, point: next.point, group: true })
    const row = next.excluded ? target.excluded[next.point].row : target.row_id[next.point]
    if (row === undefined) return setChosen({ key: target.key, point: next.point })
    setChosen({ column: target.column, row })
    const place = await attempt(() => askEngine('find_row', { table: sheet.table.id, row_id: row }))
    const cell = { row: place ?? 0, column: sheet.table.columns.findIndex((column) => column.id === target.column) }
    if (place === null) say('A filter hides the row of this point in the table.')
    else if (place !== undefined) sheet.select({ anchor: cell, focus: cell })
  }

  /** For the table below the graph: selects cells, and the point of a single cell. */
  const pickCells = (selection: Selection) => {
    sheet.select(selection)
    const next = rowOfSelection(sheet, store, selection)
    if (!next || !('row' in next) || !drawing) return
    const found = pointOfRow(drawing, next.column, next.row, curve?.key ?? '')
    setChosen(next)
    if (found) return pickCurve(drawing.curves[found.curve].key)
    const shown = drawing.curves.filter((item) => item.row_id.length)
    if (!shown.length) return // Means and bars have no single rows.
    const thinned = shown.some((item) => item.points > item.x.length)
    say(thinned ? `Row ${next.row} lies between the drawn points, or outside this part of the graph. Zoom into the data to see it.` : `Row ${next.row} is not drawn, because a value is missing or it is outside the axes.`)
  }

  return { hit, pick, pickCells, forget: () => setChosen(null) }
}

export type PointChoice = ReturnType<typeof usePoint>
