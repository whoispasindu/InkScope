import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Table } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import './panels.css'
import { useSheet } from '../shared/sheet/sheet.ts'

/** The row of sheet tabs below the table, with keyboard navigation and in-place rename. */
export function SheetTabs() {
  const { project, table, openTable, change } = useSheet()
  const [renaming, setRenaming] = useState<{ id: string; draft: string } | null>(null)
  const tabRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const inputRef = useRef<HTMLInputElement>(null)
  const finishedRef = useRef(false)

  const editingId = renaming?.id === table.id ? renaming.id : null

  useEffect(() => {
    tabRefs.current.get(table.id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [table.id])

  useEffect(() => {
    if (!editingId) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [editingId])

  const startRename = (item: Table) => {
    if (item.id !== table.id) return
    finishedRef.current = false
    setRenaming({ id: item.id, draft: item.name })
  }

  const commit = (restoreFocus: boolean) => {
    if (finishedRef.current || !renaming || renaming.id !== table.id) return
    finishedRef.current = true
    const next = renaming.draft.trim()
    setRenaming(null)
    if (next && next !== table.name) {
      void change('rename_table', { name: next })
    }
    if (restoreFocus) requestAnimationFrame(() => tabRefs.current.get(table.id)?.focus())
  }

  const cancel = () => {
    if (finishedRef.current) return
    finishedRef.current = true
    setRenaming(null)
    requestAnimationFrame(() => tabRefs.current.get(table.id)?.focus())
  }

  const onTabKeyDown = (event: KeyboardEvent, item: Table, index: number) => {
    if (event.key === 'F2') {
      if (item.id === table.id) {
        event.preventDefault()
        startRename(item)
      }
      return
    }
    const tables = project.tables
    if (tables.length < 2) return
    let nextIndex = -1
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tables.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tables.length) % tables.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = tables.length - 1
    if (nextIndex < 0) return
    event.preventDefault()
    const next = tables[nextIndex]
    openTable(next.id)
    tabRefs.current.get(next.id)?.focus()
  }

  return (
    <div className="sheet-tabs" role="tablist" aria-label="Sheets" onWheel={(event) => (event.currentTarget.scrollLeft += event.deltaY)}>
      {project.tables.map((item, index) => {
        const isOpen = item.id === table.id
        if (isOpen && editingId === item.id && renaming) {
          return (
            <div key={item.id} className="sheet-tab-edit">
              <Icon name="table" size={14} color="var(--icon-table)" />
              <input
                ref={inputRef}
                aria-label="Rename sheet"
                value={renaming.draft}
                spellCheck={false}
                onChange={(event) => setRenaming({ id: item.id, draft: event.target.value })}
                onBlur={() => commit(false)}
                onKeyDown={(event) => {
                  event.stopPropagation()
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    commit(true)
                  } else if (event.key === 'Escape') {
                    event.preventDefault()
                    cancel()
                  }
                }}
              />
            </div>
          )
        }
        return (
          <button
            key={item.id}
            ref={(node) => {
              if (node) tabRefs.current.set(item.id, node)
              else tabRefs.current.delete(item.id)
            }}
            type="button"
            role="tab"
            aria-selected={isOpen}
            tabIndex={isOpen ? 0 : -1}
            className="sheet-tab"
            title={item.name}
            onClick={() => openTable(item.id)}
            onDoubleClick={() => startRename(item)}
            onKeyDown={(event) => onTabKeyDown(event, item, index)}
          >
            <Icon name="table" size={14} color="var(--icon-table)" />
            <span className="cut">{item.name}</span>
          </button>
        )
      })}
    </div>
  )
}
