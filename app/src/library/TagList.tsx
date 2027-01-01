import { useState } from 'react'
import { Icon } from '../shared/Icon.tsx'
import { useLibraryContext } from './libraryContext.ts'
import { tagColor } from './tagColor.ts'

/** Foldable tag filter list at the bottom of the Library sidebar. */
export function TagList({ onDone }: { onDone: () => void }) {
  const { tags, view, toggleTag } = useLibraryContext()
  const [open, setOpen] = useState(true)
  const [query, setQuery] = useState('')

  const filter = query.trim().toLowerCase()
  const shown = filter ? tags.filter((tag) => tag.toLowerCase().includes(filter)) : tags

  return (
    <div className="library-tags-box">
      <button className="leaf library-tags-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Tags</span>
        <Icon name={open ? 'up' : 'down'} size={15} />
      </button>
      {open && (
        <>
          <div className="library-tags-list">
            {shown.map((tag) => (
              <button
                key={tag}
                className="library-tag-btn"
                aria-pressed={view.tag === tag}
                onClick={() => {
                  toggleTag(tag)
                  onDone()
                }}
              >
                <span className="library-tag-dot" aria-hidden="true" style={{ background: tagColor(tag) }} />
                {tag}
              </button>
            ))}
            {shown.length === 0 && (
              <span className="library-tags-none">{filter ? 'No tag has this name.' : 'No tags yet.'}</span>
            )}
          </div>
          <div className="library-tag-filter">
            <Icon name="search" size={16} />
            <input
              value={query}
              placeholder="Filter tags"
              aria-label="Filter tags"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </>
      )}
    </div>
  )
}
