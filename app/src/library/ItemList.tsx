import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { PointMenu, type MenuItem } from '../shared/controls.tsx'
import { Icon } from '../shared/Icon.tsx'
import type { LibraryItem } from '../shared/library/libraryEngine.ts'
import type { LibraryColumn } from '../shared/library/libraryView.ts'
import { REFERENCE_KINDS } from '../shared/library/referenceKinds.ts'
import { many, whole } from '../shared/text.ts'
import { useCopyText } from '../shared/useCopyText.ts'
import { useLibraryContext } from './libraryContext.ts'
import { COLUMN_LABELS, gridTemplate, nextSort, ROW_HEIGHT, shownColumns } from './libraryList.ts'
import { scrollRowIntoView, useItemKeys } from './useItemKeys.ts'

const OVERSCAN = 8

interface ContextMenuState {
  x: number
  y: number
  items: LibraryItem[]
}

/** Virtualized references table with sorting, responsive columns, keyboard navigation and context menu. */
export function ItemList() {
  const {
    library, view, group, rows, pickedIds, pickedItems, counts, placeCounts,
    goGroup, setSort, setPicked, clearFilters, openEditItem, openCite, moveToTrash, restoreItems, deleteForGood,
  } = useLibraryContext()
  const copyText = useCopyText()
  const gridRef = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState({ width: 1000, height: 600 })
  const [scrollTop, setScrollTop] = useState(0)
  const [menu, setMenu] = useState<ContextMenuState | null>(null)

  useEffect(() => {
    const node = gridRef.current
    if (!node) return
    const measure = () => setViewport({ width: node.clientWidth, height: node.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const { onRowClick, onKeyDown } = useItemKeys({
    gridRef, rows, pickedIds, pickedItems, group, setPicked, openEditItem, moveToTrash,
  })
  const lastRevealed = useRef('')
  useEffect(() => {
    if (pickedIds.length !== 1) return
    const id = pickedIds[0]
    if (id === lastRevealed.current) return
    const index = rows.findIndex((row) => row.id === id)
    if (index < 0) return
    lastRevealed.current = id
    scrollRowIntoView(gridRef.current, index)
  }, [pickedIds, rows])

  const columns = useMemo(() => shownColumns(view.columns, viewport.width), [view.columns, viewport.width])
  const template = useMemo(() => gridTemplate(columns), [columns])
  const pickedSet = useMemo(() => new Set(pickedIds), [pickedIds])

  const totalHeight = rows.length * ROW_HEIGHT
  const clampedTop = Math.min(scrollTop, Math.max(0, totalHeight - viewport.height))
  const start = Math.max(0, Math.floor(clampedTop / ROW_HEIGHT) - OVERSCAN)
  const end = Math.min(rows.length, Math.ceil((clampedTop + viewport.height) / ROW_HEIGHT) + OVERSCAN)
  const visible = rows.slice(start, end)
  const topSpace = start * ROW_HEIGHT
  const bottomSpace = (rows.length - end) * ROW_HEIGHT

  const onRowMenu = (item: LibraryItem, event: MouseEvent) => {
    event.preventDefault()
    const targets = pickedSet.has(item.id) ? pickedItems : [item]
    if (!pickedSet.has(item.id)) setPicked([item.id])
    setMenu({ x: event.clientX, y: event.clientY, items: targets })
  }

  const menuItems = (targets: LibraryItem[]): MenuItem[] => {
    if (group === 'trash' || targets[0]?.trashed) {
      return [
        { text: 'Put it back', run: () => restoreItems(targets) },
        { text: 'Delete for good…', run: () => deleteForGood(targets) },
      ]
    }
    return [
      { text: 'Edit…', off: targets.length !== 1, run: () => openEditItem(targets[0]) },
      { text: 'Cite in the paper…', run: () => openCite(targets) },
      {
        text: 'Copy the key',
        run: () => copyText(targets.map((item) => item.key).join(', '), targets.length === 1 ? `${targets[0].key} is copied.` : 'The keys are copied.'),
      },
      { text: 'Move to the Trash', run: () => moveToTrash(targets) },
    ]
  }

  const looking = Boolean(view.words.trim() || view.tag)
  const emptyHead = looking ? 'Nothing found' : group === 'trash' ? 'The Trash is empty' : 'No items here'
  const emptyText = looking
    ? 'Try another word, or show everything.'
    : group === 'trash'
      ? 'Deleted items wait here until you remove them for good.'
      : 'Add a new item, or import a .bib file.'

  const rowStyle = { gridTemplateColumns: template.columns, minWidth: template.minWidth }
  const countText = `${many(rows.length, 'item')}${view.tag ? ` with the tag ${view.tag}` : ''}${pickedItems.length > 1 ? `, ${whole(pickedItems.length)} selected` : ''}`

  return (
    <>
      <div
        ref={gridRef}
        role="grid"
        aria-label="References"
        aria-rowcount={rows.length + 1}
        tabIndex={0}
        className="library-grid"
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
        onKeyDown={onKeyDown}
      >
        <div role="row" aria-rowindex={1} className="library-grid-head" style={rowStyle}>
          {columns.map((col) => {
            const sorted = view.sort?.column === col
            const sortDir = !sorted ? 'none' : view.sort!.down ? 'descending' : 'ascending'
            const isUses = col === 'uses'
            const tip = isUses ? 'Places in the paper' : `Sort by ${COLUMN_LABELS[col].toLowerCase()}`
            return (
              <div key={col} role="columnheader" aria-sort={sortDir} className="library-grid-th">
                <button
                  className={isUses ? 'library-th-btn center' : 'library-th-btn'}
                  title={tip}
                  aria-label={tip}
                  onClick={() => setSort(nextSort(view.sort, col))}
                >
                  {isUses ? <Icon name="quote" size={15} /> : <span>{COLUMN_LABELS[col]}</span>}
                  {sorted && <Icon name={view.sort!.down ? 'down' : 'up'} size={13} />}
                </button>
              </div>
            )
          })}
          <div role="columnheader" aria-sort="none" className="library-grid-th">
            <span className="library-th-icon" title="Private notes" aria-label="Private notes">
              <Icon name="note" size={15} />
            </span>
          </div>
        </div>

        {topSpace > 0 && <div style={{ height: topSpace }} aria-hidden="true" />}
        {visible.map((item, offset) => {
          const index = start + offset
          const selected = pickedSet.has(item.id)
          const uses = placeCounts.get(item.key) ?? 0
          return (
            <div
              key={item.id}
              role="row"
              aria-rowindex={index + 2}
              aria-selected={selected}
              className={selected ? 'library-row chosen' : index % 2 === 1 ? 'library-row odd' : 'library-row'}
              style={rowStyle}
              onClick={(event) => onRowClick(item, index, event)}
              onDoubleClick={() => openEditItem(item)}
              onContextMenu={(event) => onRowMenu(item, event)}
            >
              {columns.map((col) => (
                <Cell key={col} item={item} column={col} uses={uses} />
              ))}
              <div role="gridcell" className="library-cell center quiet" title={item.note || undefined}>
                {item.note && <Icon name="note" size={16} />}
              </div>
            </div>
          )
        })}
        {bottomSpace > 0 && <div style={{ height: bottomSpace }} aria-hidden="true" />}

        {rows.length === 0 && (
          <div className="library-empty">
            <strong>{emptyHead}</strong>
            <p>{emptyText}</p>
            {looking && (
              <button className="box" onClick={clearFilters}>
                Show everything
              </button>
            )}
          </div>
        )}
      </div>

      <div className="library-list-foot">
        <span className="library-list-count">{countText}</span>
        <button className="library-foot-cited" onClick={() => goGroup('cited')}>
          <Icon name="quote" size={15} />
          {whole(counts.cited)} cited in {many(library.places.length, 'place')}
        </button>
      </div>

      {menu && <PointMenu x={menu.x} y={menu.y} label="Item actions" items={menuItems(menu.items)} onClose={() => setMenu(null)} />}
    </>
  )
}

function Cell({ item, column, uses }: { item: LibraryItem; column: LibraryColumn; uses: number }) {
  if (column === 'title') {
    return (
      <div role="gridcell" className="library-cell title" title={item.title}>
        <Icon name={REFERENCE_KINDS[item.kind].icon} size={16} />
        <span className="cut">{item.title}</span>
      </div>
    )
  }
  if (column === 'uses') {
    return (
      <div role="gridcell" className="library-cell center quiet" title={uses ? `Cited in ${many(uses, 'place')}` : undefined}>
        <span className="cut">{uses > 0 ? whole(uses) : ''}</span>
      </div>
    )
  }
  if (column === 'kind') {
    const label = REFERENCE_KINDS[item.kind].name
    return (
      <div role="gridcell" className="library-cell quiet" title={label}>
        <span className="cut">{label}</span>
      </div>
    )
  }
  const text = item[column]
  return (
    <div role="gridcell" className="library-cell quiet" title={text || undefined}>
      <span className="cut">{text}</span>
    </div>
  )
}
