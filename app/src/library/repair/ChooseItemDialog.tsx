import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useApp } from '../../shared/app.ts'
import { Dialog } from '../../shared/controls.tsx'
import { Icon } from '../../shared/Icon.tsx'
import type { CitedPlace, LibraryItem } from '../../shared/library/libraryEngine.ts'
import { aboutItem, hasWords } from '../../shared/library/libraryView.ts'
import '../../shared/library/reference.css'
import '../../shared/project/project.css'
import { whole } from '../../shared/text.ts'

const MAX_RESULTS = 100

/** Searches the library for the item that one citation of the paper should have. */
export function ChooseItemDialog({ place, off, onChoose, onClose }: { place: CitedPlace; off: boolean; onChoose: (item: string) => void; onClose: () => void }) {
  const { library } = useApp()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const listId = useId()
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])

  const trimmed = query.trim()

  const { items, extra } = useMemo(() => {
    const live = library?.items.filter((item) => !item.trashed) ?? []
    const matched = trimmed ? live.filter((item) => hasWords(item, trimmed)) : live
    return { items: matched.slice(0, MAX_RESULTS), extra: Math.max(0, matched.length - MAX_RESULTS) }
  }, [library, trimmed])

  const safeIndex = items.length ? Math.min(activeIndex, items.length - 1) : -1
  const activeOptionId = safeIndex >= 0 ? `${listId}-${safeIndex}` : undefined

  useEffect(() => {
    if (safeIndex >= 0) itemRefs.current[safeIndex]?.scrollIntoView({ block: 'nearest' })
  }, [safeIndex])

  const choose = (item: LibraryItem) => {
    if (!off) onChoose(item.id)
  }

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
    <Dialog title={`Choose an item for ${place.key}`} width={560} onClose={onClose}>
      <p className="dialog-text">
        {place.file}, line {place.line}. InkScope changes only this place.
      </p>
      <div className="search-box">
        <Icon name="search" size={16} />
        <input
          role="combobox"
          aria-label="Search your library"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={activeOptionId}
          placeholder="Search title, author, year, key, notes"
          spellCheck={false}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActiveIndex(0)
          }}
          onKeyDown={onInputKeyDown}
        />
      </div>

      <div id={listId} className="search-list" role="listbox" aria-label="Library items">
        {items.map((item, index) => {
          const selected = index === safeIndex
          const about = aboutItem(item)
          const label = item.title || item.key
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
              className="search-item repair-pick-item"
              disabled={off}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(item)}
            >
              <span className="repair-pick-main">
                <strong className="cut" title={label}>{label}</strong>
                {about && <small className="cut" title={about}>{about}</small>}
              </span>
              <span className="cite-key repair-pick-key cut" title={item.key}>{item.key}</span>
            </button>
          )
        })}
        {items.length === 0 && trimmed && <p className="search-empty">Nothing found for “{trimmed}”.</p>}
        {items.length === 0 && !trimmed && <p className="search-empty">Your library has no items yet.</p>}
        {extra > 0 && <p className="search-more">And {whole(extra)} more. Type more letters.</p>}
      </div>

      <div className="foot">
        <button type="button" className="box big" onClick={onClose}>Cancel</button>
      </div>
    </Dialog>
  )
}
