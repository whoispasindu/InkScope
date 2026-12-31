import { useState } from 'react'

/** The text of a note on the page. Enter keeps it, Escape does not. Null removes the note. */
export function NoteField({ text, onDone }: { text: string; onDone: (text: string | null) => void }) {
  const [draft, setDraft] = useState(text)
  return (
    <>
      <input
        aria-label="Text on the graph"
        value={draft}
        autoFocus
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={(event) => (event.relatedTarget as HTMLElement | null)?.dataset.remove === undefined && onDone(draft.trim() || null)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') onDone(text)
        }}
      />
      <button className="box" data-remove onClick={() => onDone(null)}>Remove</button>
    </>
  )
}
