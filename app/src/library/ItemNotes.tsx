import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { Fold } from '../shared/controls.tsx'
import type { LibraryItem } from '../shared/library/libraryEngine.ts'

/** Private notes textarea that saves on blur or unmount only when the text changed. */
export function ItemNotes({ item }: { item: LibraryItem }) {
  const { changeLibrary } = useApp()
  const [draft, setDraft] = useState(item.note)
  const [lastSaved, setLastSaved] = useState(item.note)
  const stateRef = useRef({ id: item.id, draft: item.note, saved: item.note, save: changeLibrary })

  if (lastSaved !== item.note) {
    setLastSaved(item.note)
    if (draft === lastSaved) setDraft(item.note) // Not while the user types the next words.
  }

  useEffect(() => {
    stateRef.current.id = item.id
    stateRef.current.saved = item.note
    stateRef.current.draft = draft
    stateRef.current.save = changeLibrary
  }, [item.id, item.note, draft, changeLibrary])

  const saveIfChanged = useCallback(() => {
    const cur = stateRef.current
    if (cur.draft === cur.saved) return
    cur.saved = cur.draft
    void cur.save('change_items', { items: [cur.id], what: 'note', value: cur.draft })
  }, [])

  useEffect(() => () => saveIfChanged(), [saveIfChanged])

  return (
    <Fold title="Private notes">
      <textarea
        className="library-textarea"
        rows={3}
        value={draft}
        placeholder="Write a note for yourself"
        aria-label="Private notes"
        onChange={(event) => {
          const next = event.target.value
          stateRef.current.draft = next
          setDraft(next)
        }}
        onBlur={saveIfChanged}
      />
      <p className="hint library-notes-hint">Notes never go into your paper or refs.bib.</p>
    </Fold>
  )
}
