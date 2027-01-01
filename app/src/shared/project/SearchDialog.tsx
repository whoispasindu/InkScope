import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useApp } from '../app.ts'
import { analysisInfo } from '../analysisKinds.ts'
import { Dialog, type MenuItem } from '../controls.tsx'
import type { Project } from '../engine.ts'
import { kindInfo } from '../graphKinds.ts'
import { Icon } from '../Icon.tsx'
import type { IconName } from '../iconPaths.ts'
import { REFERENCE_KINDS } from '../library/referenceKinds.ts'
import { aboutItem, FIRST_VIEW, hasWords } from '../library/libraryView.ts'
import { whole } from '../text.ts'
import './project.css'
import { useOpenSheet } from '../sheet/useOpenSheet.ts'

const MAX_RESULTS = 50

interface SearchResult {
  id: string
  icon: IconName
  iconColor?: string
  title: string
  meta?: string
  run: () => void
}

/** Quick project-wide search for sheets, graphs, pages, reports, columns, references and commands, opened with Ctrl+K. */
export function SearchDialog({ project, commands, onClose }: { project: Project; commands: MenuItem[]; onClose: () => void }) {
  const { showGraph, showFigure, showAnalysis, library, setLibraryView, showLibrary } = useApp()
  const openTable = useOpenSheet()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const listId = useId()
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])

  const trimmed = query.trim()

  const { items, extra } = useMemo(() => {
    const lower = trimmed.toLowerCase()
    const words = lower.split(/\s+/)
    const starts: SearchResult[] = []
    const others: SearchResult[] = []
    /** `name` decides the order, and `more` is searched too. */
    const offer = (name: string, more: string, result: () => SearchResult) => {
      const text = `${name} ${more}`.toLowerCase()
      if (words.every((word) => text.includes(word))) (name.toLowerCase().startsWith(lower) ? starts : others).push(result())
    }
    for (const sheet of project.tables) {
      offer(sheet.name, '', () => ({ id: sheet.id, icon: 'table', iconColor: 'var(--icon-table)', title: sheet.name, run: () => openTable(sheet) }))
    }
    for (const graph of project.graphs) {
      const { icon, color, name } = kindInfo(graph.kind)
      offer(graph.name, name, () => ({ id: graph.id, icon, iconColor: color, title: graph.name, meta: name, run: () => showGraph(graph.id) }))
    }
    for (const figure of project.figures) {
      offer(figure.name, 'page', () => ({ id: figure.id, icon: 'layout', iconColor: 'var(--icon-purple)', title: figure.name, meta: 'Page', run: () => showFigure(figure.id) }))
    }
    for (const analysis of project.analyses) {
      const { icon, name } = analysisInfo(analysis.kind)
      offer(analysis.name, `${name} analysis report`, () => ({ id: analysis.id, icon, iconColor: 'var(--icon-purple)', title: analysis.name, meta: name, run: () => showAnalysis(analysis.id) }))
    }
    if (lower) {
      for (const sheet of project.tables) {
        sheet.columns.forEach((column, index) =>
          offer(column.name, `${column.unit} ${column.comment} ${sheet.name}`, () => ({
            id: `${sheet.id}:${column.id}`,
            icon: 'column',
            iconColor: 'var(--icon-table)',
            title: `${column.name || column.letter}${column.unit ? ` (${column.unit})` : ''}`,
            meta: `${sheet.name}, column ${column.letter}`,
            run: () => openTable(sheet, index),
          })),
        )
      }
      for (const item of library?.items ?? []) {
        if (item.trashed || !hasWords(item, lower)) continue
        const run = () => {
          setLibraryView({ ...FIRST_VIEW, picked: [item.id] })
          showLibrary()
        }
        others.push({ id: item.id, icon: REFERENCE_KINDS[item.kind].icon, title: item.title, meta: aboutItem(item), run })
      }
    }
    for (const command of commands) {
      if (!command.off) offer(command.text, '', () => ({ id: command.text, icon: 'next', title: command.text, meta: command.keys, run: command.run }))
    }
    const found = [...starts, ...others]
    return { items: found.slice(0, MAX_RESULTS), extra: Math.max(0, found.length - MAX_RESULTS) }
  }, [commands, openTable, project, showGraph, showFigure, showAnalysis, library, setLibraryView, showLibrary, trimmed])
  const choose = (item: SearchResult) => {
    onClose()
    item.run()
  }

  const safeIndex = items.length ? Math.min(activeIndex, items.length - 1) : -1
  const activeOptionId = safeIndex >= 0 ? `${listId}-${safeIndex}` : undefined

  useEffect(() => {
    if (safeIndex >= 0) itemRefs.current[safeIndex]?.scrollIntoView({ block: 'nearest' })
  }, [safeIndex])

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (items.length) setActiveIndex((index) => (index + 1) % items.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (items.length) setActiveIndex((index) => (index - 1 + items.length) % items.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (safeIndex >= 0) choose(items[safeIndex])
    }
  }

  return (
    <Dialog title="Search this project" width={560} onClose={onClose}>
      <div className="search-box">
        <Icon name="search" size={16} />
        <input
          role="combobox"
          aria-label="Search this project"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={activeOptionId}
          placeholder="Search sheets, graphs, pages, reports, references and commands"
          spellCheck={false}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActiveIndex(0)
          }}
          onKeyDown={onInputKeyDown}
        />
      </div>

      <div id={listId} className="search-list" role="listbox" aria-label="Search results">
        {items.map((item, index) => {
          const selected = index === safeIndex
          return (
            <button
              key={item.id}
              id={`${listId}-${index}`}
              ref={(node) => {
                itemRefs.current[index] = node
              }}
              type="button"
              role="option"
              aria-selected={selected}
              tabIndex={-1}
              className="search-item"
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(item)}
            >
              <Icon name={item.icon} size={16} color={item.iconColor} />
              <span className="search-main cut" title={item.title}>
                {item.title}
              </span>
              {item.meta && (
                <span className="search-meta cut" title={item.meta}>
                  {item.meta}
                </span>
              )}
            </button>
          )
        })}
        {items.length === 0 && trimmed && <p className="search-empty">Nothing found for “{trimmed}”.</p>}
        {extra > 0 && <p className="search-more">And {whole(extra)} more. Type more letters.</p>}
      </div>
    </Dialog>
  )
}
