import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { columnTag, editText, formatCell } from '../cells.ts'
import { isCommand, whole } from '../text.ts'
import type { CellStore } from './cellStore.ts'
import { PointMenu } from '../controls.tsx'
import { cellItems } from './cellItems.ts'
import { CellInput } from './CellInput.tsx'
import { columnColor } from './columns.ts'
import { ExcludeCells } from './ExcludeCells.tsx'
import './grid.css'
import { moveWithKey } from './gridKeys.ts'
import { areaOf, type Place } from './sheet.ts'
import type { CellActions } from './useCellActions.ts'
import { useGridMouse } from './useGridMouse.ts'
import { HEAD_WIDTH, ROW_HEIGHT, useRowScroll } from './useRowScroll.ts'
import type { SheetState } from './useSheetState.ts'

const LETTER_HEIGHT = 30
const LABEL_HEIGHT = 26

interface GridProps {
  sheet: SheetState
  store: CellStore
  actions: CellActions
  /** Also show the rows for comments and formulas */
  labels: boolean
}

/** The table. Only the visible cells exist on the page, so it stays fast with millions of rows. */
export function Grid({ sheet, store, actions, labels }: GridProps) {
  const { table, gridRows, shownRows, selection, select } = sheet
  const { columns } = table
  const [editing, setEditing] = useState<{ place: Place; text: string; before: string | null } | null>(null)
  const headHeight = LETTER_HEIGHT + LABEL_HEIGHT * (labels ? 4 : 2)
  const scroll = useRowScroll(gridRows, headHeight)
  const { box } = scroll
  useSyncExternalStore(store.subscribe, store.version)

  const cellWidth = Math.max(118, Math.min(190, Math.floor((scroll.width - HEAD_WIDTH - 1) / columns.length)))
  const top = Math.floor(scroll.top / ROW_HEIGHT)
  const bottom = Math.min(gridRows - 1, Math.floor((scroll.top + scroll.height - headHeight) / ROW_HEIGHT))
  const left = Math.min(columns.length - 1, Math.floor(scroll.left / cellWidth))
  const right = Math.min(columns.length - 1, Math.floor((scroll.left + scroll.width - HEAD_WIDTH) / cellWidth))
  const { focus } = selection
  const area = areaOf(selection)

  useEffect(() => {
    store.want(table, shownRows, { top, bottom, left, right }, focus)
  }, [store, table, shownRows, top, bottom, left, right, focus])

  useEffect(() => {
    // A menu or form that closes leaves the focus nowhere. Then it comes here, so the user can type at once.
    if (document.activeElement === document.body) box.current?.focus({ preventScroll: true })
  })

  /** Scrolls only as far as needed. */
  const reveal = (place: Place) => {
    const y = place.row * ROW_HEIGHT
    const x = place.column * cellWidth
    const roomY = scroll.height - headHeight - ROW_HEIGHT
    const roomX = Math.max(0, scroll.width - HEAD_WIDTH - cellWidth)
    scroll.scrollTo(Math.max(y - roomY, Math.min(y, scroll.top)), Math.max(x - roomX, Math.min(x, scroll.left)))
  }
  const revealFocus = useRef(reveal)
  useLayoutEffect(() => {
    revealFocus.current = reveal
  })
  useLayoutEffect(() => revealFocus.current(focus), [focus, table.id])

  const startEdit = (place: Place, typed?: string) => {
    const column = columns[place.column]
    if (column.formula) return sheet.change('set_cell', { row: place.row, column: column.id, text: '' }) // The engine explains why not.
    const cell = store.cell(place.row, place.column)
    // While a cell is still loading, its old value is not known. Typing a new one works all the same.
    const before = !cell && place.row < shownRows ? null : editText(cell?.value ?? null, column)
    const text = typed ?? before
    if (text === null) return
    select({ anchor: place, focus: place })
    setEditing({ place, text, before })
  }
  const endEdit = (text: string | null, move?: [number, number]) => {
    if (!editing) return
    const { place, before } = editing
    setEditing(null)
    box.current?.focus()
    if (text !== null) void sheet.typeCell(place.row, columns[place.column].id, text, before)
    if (!move) return
    const next = { row: Math.max(0, Math.min(gridRows - 1, place.row + move[0])), column: Math.max(0, Math.min(columns.length - 1, place.column + move[1])) }
    select({ anchor: next, focus: next })
  }

  const rowY = (row: number) => headHeight + row * ROW_HEIGHT - scroll.top
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const mouse = useGridMouse({ sheet, actions, cellWidth, headHeight, scroll, startEdit, onMenu: (x, y) => setMenu({ x, y }) })

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.target !== box.current) return
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault()
      const rect = box.current.getBoundingClientRect()
      return setMenu({ x: rect.left + HEAD_WIDTH + (focus.column + 0.5) * cellWidth - scroll.left, y: rect.top + rowY(focus.row + 1) })
    }
    const command = isCommand(event)
    const next = moveWithKey(event, focus, { rows: gridRows, dataRows: shownRows, columns: columns.length, page: Math.max(1, bottom - top - 1) })
    const letter = event.key.toLowerCase()
    const lastRow = Math.max(0, shownRows - 1)
    if (next) select({ anchor: event.shiftKey ? selection.anchor : next, focus: next })
    else if (command && letter === 'a') select({ anchor: { row: lastRow, column: columns.length - 1 }, focus: { row: 0, column: 0 } })
    else if (event.ctrlKey && event.key === ' ') select({ anchor: { row: lastRow, column: selection.anchor.column }, focus: { row: 0, column: focus.column } })
    else if (event.shiftKey && event.key === ' ') select({ anchor: { row: selection.anchor.row, column: columns.length - 1 }, focus: { row: focus.row, column: 0 } })
    else if (command && letter === 'd') void actions.fillDown()
    else if (event.key === 'Enter' || event.key === 'F2') void startEdit(focus)
    else if (event.key === 'Delete' || event.key === 'Backspace') void actions.clear()
    else if (!command && !event.altKey && event.key.length === 1 && event.key !== ' ') void startEdit(focus, event.key)
    else return
    event.preventDefault()
  }
  const fromGrid = (act: (event: React.ClipboardEvent) => void) => (event: React.ClipboardEvent) => {
    if (event.target !== box.current) return
    event.preventDefault()
    act(event)
  }

  const shownColumns = columns.slice(left, right + 1).map((column, i) => ({ column, index: left + i, x: HEAD_WIDTH + (left + i) * cellWidth - scroll.left }))
  const rows = Array.from({ length: Math.max(0, bottom - top + 1) }, (_, i) => top + i)
  const labelRows = [
    { name: 'Long Name', className: 'sheet-name', text: (i: number) => columns[i].name },
    { name: 'Units', className: '', text: (i: number) => columns[i].unit },
    ...(labels
      ? [
          { name: 'Comments', className: '', text: (i: number) => columns[i].comment },
          { name: 'F(x)=', className: 'sheet-formula', text: (i: number) => columns[i].formula },
        ]
      : []),
  ]

  return (
    <>
      <div
        ref={box}
        className="sheet-grid"
        role="grid"
        tabIndex={0}
        aria-label={`Cells of ${table.name}. Use the arrow keys to move.`}
        aria-rowcount={gridRows}
        aria-colcount={columns.length}
        aria-multiselectable
        aria-activedescendant="active-cell"
        onScroll={scroll.onScroll}
        onKeyDown={onKeyDown}
        onCopy={fromGrid(() => void actions.copy())}
        onCut={fromGrid(() => void actions.cut())}
        onPaste={fromGrid((event) => void actions.paste(event.clipboardData.getData('text/plain')))}
      >
        <div className="sheet-size" style={{ width: HEAD_WIDTH + columns.length * cellWidth, height: scroll.contentHeight }}>
          <div className="sheet-window" style={{ width: scroll.width, height: scroll.height }} onMouseDown={mouse.onMouseDown} onDoubleClick={mouse.onDoubleClick} onContextMenu={mouse.onContextMenu}>
            {rows.map((row) => {
              const inside = row >= area.top && row <= area.bottom
              const id = table.view ? store.rowId(row, left) : row + 1
              return (
                <div key={row} role="row" aria-rowindex={row + 1} className="sheet-row" style={{ transform: `translateY(${rowY(row)}px)` }}>
                  {shownColumns.map(({ column, index, x }) => {
                    const cell = row < shownRows ? store.cell(row, index) : undefined
                    const active = row === focus.row && index === focus.column
                    const chosen = inside && index >= area.left && index <= area.right
                    const text = cell ? formatCell(cell.value, column) : ''
                    const classes = ['sheet-cell', column.kind]
                    if (cell?.edited) classes.push('edited')
                    if (cell?.excluded) classes.push('excluded')
                    if (column.formula) classes.push('calculated')
                    if (active) classes.push('active')
                    else if (chosen) classes.push('chosen')
                    else if (index === focus.column) classes.push('beside')
                    return (
                      <div
                        key={column.id}
                        id={active ? 'active-cell' : undefined}
                        role="gridcell"
                        aria-colindex={index + 1}
                        aria-selected={chosen}
                        className={classes.join(' ')}
                        style={{ left: x, width: cellWidth }}
                        title={cell?.excluded ? `Excluded: ${cell.excluded}` : cell?.edited ? `Edited. Before: ${editText(cell.before, column) || 'empty'}` : text.length > 14 ? text : undefined}
                      >
                        {text}
                      </div>
                    )
                  })}
                  <div role="rowheader" className={inside ? 'sheet-row-head chosen' : 'sheet-row-head'}>{id === undefined ? '' : id > 999_999 ? id : whole(id)}</div>
                </div>
              )
            })}
            {mouse.fillRow !== null && (
              <div
                className="sheet-fill-area"
                style={{
                  left: HEAD_WIDTH + area.left * cellWidth - scroll.left,
                  width: (area.right - area.left + 1) * cellWidth,
                  top: rowY(Math.min(area.top, mouse.fillRow)),
                  height: (Math.max(area.bottom, mouse.fillRow) - Math.min(area.top, mouse.fillRow) + 1) * ROW_HEIGHT,
                }}
              />
            )}
            {!editing && area.bottom >= top && area.bottom <= bottom && (
              <div className="sheet-fill" data-fill title="Drag to continue these cells" style={{ left: HEAD_WIDTH + (area.right + 1) * cellWidth - scroll.left - 7, top: rowY(area.bottom + 1) - 7 }} />
            )}
            {editing && (
              <CellInput
                key={`${editing.place.row}:${editing.place.column}`}
                text={editing.text}
                left={HEAD_WIDTH + editing.place.column * cellWidth - scroll.left}
                top={rowY(editing.place.row)}
                width={cellWidth}
                alignRight={columns[editing.place.column].kind === 'number'}
                onEnd={endEdit}
              />
            )}
            <div className="sheet-head" style={{ height: headHeight }}>
              <div role="row" className="sheet-letters">
                {shownColumns.map(({ column, index, x }) => (
                  <div
                    key={column.id}
                    role="columnheader"
                    aria-colindex={index + 1}
                    title={`Select column ${column.letter}`}
                    className={index >= area.left && index <= area.right ? 'chosen' : ''}
                    style={{ left: x, width: cellWidth, borderTopColor: columnColor(columns, index) }}
                  >
                    {columnTag(column)}
                    {table.view?.sort?.column === column.id && <span aria-label={table.view.sort.descending ? 'Largest first' : 'Smallest first'}>{table.view.sort.descending ? '↓' : '↑'}</span>}
                  </div>
                ))}
                <div className="sheet-corner" role="columnheader" title="Select all cells" />
              </div>
              {labelRows.map((label) => (
                <div key={label.name} role="row" className={`sheet-label ${label.className}`}>
                  {shownColumns.map(({ column, index, x }) => (
                    <div key={column.id} role="gridcell" title={label.text(index)} style={{ left: x, width: cellWidth }}>{label.text(index)}</div>
                  ))}
                  <div role="rowheader" className="sheet-row-head">{label.name}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      {menu && <PointMenu {...menu} label="Selected cells" items={cellItems(sheet, actions)} onClose={() => setMenu(null)} />}
      {actions.toExclude && <ExcludeCells sheet={sheet} actions={actions} toExclude={actions.toExclude} />}
    </>
  )
}
