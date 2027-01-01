import { useState, type KeyboardEvent } from 'react'
import { useApp } from '../shared/app.ts'
import { Fold } from '../shared/controls.tsx'
import { Icon } from '../shared/Icon.tsx'
import type { LibraryItem } from '../shared/library/libraryEngine.ts'
import { useLibraryContext } from './libraryContext.ts'
import { tagColor } from './tagColor.ts'

/** Tags section of the details panel: remove existing tags or press Enter to add a new one. */
export function ItemTags({ item }: { item: LibraryItem }) {
  const { changeLibrary } = useApp()
  const { tags: allTags } = useLibraryContext()
  const [text, setText] = useState('')

  const add = () => {
    const clean = text.trim()
    setText('')
    if (!clean) return
    if (item.tags.some((tag) => tag.toLowerCase() === clean.toLowerCase())) return
    const existing = allTags.find((tag) => tag.toLowerCase() === clean.toLowerCase()) ?? clean
    void changeLibrary('change_items', { items: [item.id], what: 'add_tag', value: existing })
  }

  const remove = (tag: string) => {
    void changeLibrary('change_items', { items: [item.id], what: 'remove_tag', value: tag })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    add()
  }

  return (
    <Fold title="Tags">
      <div className="library-item-tags">
        {item.tags.map((tag) => (
          <span key={tag} className="library-tag-pill">
            <span className="library-tag-dot" aria-hidden="true" style={{ background: tagColor(tag) }} />
            <span>{tag}</span>
            <button
              className="library-tag-drop"
              title={`Remove the tag ${tag}`}
              aria-label={`Remove the tag ${tag}`}
              onClick={() => remove(tag)}
            >
              <Icon name="close" size={13} />
            </button>
          </span>
        ))}
        <input
          className="library-tag-input"
          value={text}
          maxLength={40}
          placeholder="Add a tag"
          aria-label="Add a tag. Press Enter to add it."
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
        />
      </div>
    </Fold>
  )
}
