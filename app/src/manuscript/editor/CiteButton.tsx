import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../../shared/app.ts'
import { Icon } from '../../shared/Icon.tsx'
import type { LibraryItem } from '../../shared/library/libraryEngine.ts'
import { aboutItem, hasWords } from '../../shared/library/libraryView.ts'
import '../../shared/library/reference.css'
import { many, whole } from '../../shared/text.ts'
import type { PaperEditor } from './paperEditor.ts'
import { PopButton } from './PopButton.tsx'

const MOST_SHOWN = 100
/** Room for the sentence of the cursor below the panel */
const SENTENCE = 48

interface CiteButtonProps {
  editor: PaperEditor
  cited: ReadonlyMap<string, number>
  off: boolean
  onCite: (items: string[]) => void
}

/** Searches the library and cites one or more items at the cursor. */
export function CiteButton({ editor, cited, off, onCite }: CiteButtonProps) {
  return (
    <PopButton name="Cite from your library" off={off} className="tool" face={<Icon name="quote" size={17} />}>
      {(close) => (
        <CitePanel
          editor={editor}
          cited={cited}
          onCite={(items) => {
            close()
            onCite(items)
          }}
        />
      )}
    </PopButton>
  )
}

function CitePanel({ editor, cited, onCite }: Omit<CiteButtonProps, 'off'>) {
  const { library, libraryProblem, showLibrary } = useApp()
  const [words, setWords] = useState('')
  const [ticked, setTicked] = useState<readonly string[]>([])
  const box = useRef<HTMLFormElement>(null)
  useEffect(() => editor.markCursor(box.current!.getBoundingClientRect().bottom + SENTENCE), [editor])
  const live = useMemo(() => library?.items.filter((item) => !item.trashed) ?? [], [library])
  const found = useMemo(() => live.filter((item) => hasWords(item, words)), [live, words])
  const chosen = ticked.length ? ticked : words.trim() && found.length ? [found[0].id] : []
  const tick = (id: string) => setTicked(ticked.includes(id) ? ticked.filter((other) => other !== id) : [...ticked, id])
  return (
    <form
      className="cite-panel"
      ref={box}
      onSubmit={(event) => {
        event.preventDefault()
        if (chosen.length) onCite([...chosen])
      }}
    >
      <div className="cite-search">
        <Icon name="search" size={16} />
        <input type="search" autoFocus value={words} placeholder="Search your library" aria-label="Search your library" spellCheck={false} onChange={(event) => setWords(event.target.value)} />
      </div>
      <div className="cite-items" role="group" aria-label="Items">
        {found.slice(0, MOST_SHOWN).map((item) => <CiteRow key={item.id} item={item} on={ticked.includes(item.id)} places={cited.get(item.key) ?? 0} onTick={() => tick(item.id)} />)}
        {found.length > MOST_SHOWN && <p className="hint">And {whole(found.length - MOST_SHOWN)} more. Type more letters.</p>}
        {!found.length && <p className="hint">{live.length ? 'Nothing in your library has these words.' : library ? 'Your library is empty. Make a new item, or import a .bib file on the Library tab.' : libraryProblem || 'Reading your library…'}</p>}
      </div>
      <div className="cite-foot">
        <button type="button" onClick={() => showLibrary({ form: {} })}>New item…</button>
        <button type="button" onClick={() => showLibrary()}>Open the library</button>
        <span className="project-space" />
        <button className="main" disabled={!chosen.length}>{chosen.length > 1 ? `Cite ${chosen.length} items` : 'Cite'}</button>
      </div>
    </form>
  )
}

function CiteRow({ item, on, places, onTick }: { item: LibraryItem; on: boolean; places: number; onTick: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} className="cite-row" onClick={onTick}>
      <span className="cite-tick" aria-hidden="true"><Icon name="tick" size={13} /></span>
      <span><strong className="cut" title={item.title}>{item.title}</strong><small className="cut">{aboutItem(item)}</small></span>
      <span><span className="cite-key">{item.key}</span><small>{places > 0 && `Cited in ${many(places, 'place')}`}</small></span>
    </button>
  )
}
