import { useEffect, useMemo, useRef, useState } from 'react'
import { ToolButton } from '../../shared/stage/ToolButton.tsx'
import { many } from '../../shared/text.ts'
import { useStore } from '../../shared/useStore.ts'
import type { PaperEditor } from './paperEditor.ts'
import { findInFiles, type NamedText } from './paperIndex.ts'

interface FindBarProps {
  editor: PaperEditor
  files: readonly NamedText[]
  /** True to start with the places in all files */
  everywhere: boolean
  off: boolean
  onGo: (file: string, line: number) => void
  say: (words: string) => void
}

/** Finds and replaces words in the open file, and finds them in all files. */
export function FindBar({ editor, files, everywhere, off, onGo, say }: FindBarProps) {
  const { find, file } = useStore(editor)
  const [all, setAll] = useState(everywhere)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => field.current?.select(), [])
  const words = find?.words ?? ''
  const hits = useMemo(() => (all && words ? findInFiles(words, files) : null), [all, words, files])
  if (!find) return null
  const replaceAll = () => {
    const count = editor.replaceAll()
    if (count) say(`${many(count, 'place')} changed in ${file}. Undo brings them back.`)
  }
  const keys = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') editor.findNext(event.shiftKey ? -1 : 1)
    else if (event.key === 'Escape') editor.closeFind()
    else return
    event.preventDefault()
  }
  return (
    <>
      <div className="write-find" role="search" onKeyDown={(event) => event.target instanceof HTMLInputElement && keys(event)}>
        <input ref={field} value={words} placeholder="Find" aria-label="Find" spellCheck={false} onChange={(event) => editor.findWords(event.target.value, find.replace)} />
        <input value={find.replace} placeholder="Replace with" aria-label="Replace with" spellCheck={false} disabled={off} onChange={(event) => editor.findWords(words, event.target.value)} />
        <span role="status">{!words ? '' : !find.count ? 'Not found' : find.at ? `${find.at} of ${find.count}` : `${find.count} found`}</span>
        <ToolButton text="Earlier place" icon="up" run={() => editor.findNext(-1)} />
        <ToolButton text="Next place" icon="down" run={() => editor.findNext(1)} />
        <button className="box" disabled={off || !find.count} onClick={replaceAll}>Replace all</button>
        <button className="box" aria-pressed={all} onClick={() => setAll(!all)}>{all ? 'Only this file' : 'All files'}</button>
        <ToolButton text="Close" icon="close" run={editor.closeFind} />
      </div>
      {hits && hits.places.length > 0 && (
        <div className="write-hits" role="region" aria-label="Places in all files">
          {hits.places.map((place) => (
            <button key={`${place.file} ${place.from}`} onClick={() => onGo(place.file, place.line)}><small>{place.file}, {place.line}</small><span className="mono cut">{place.words}</span></button>
          ))}
          {hits.more > 0 && <p className="hint">and {many(hits.more, 'more place')}</p>}
        </div>
      )}
    </>
  )
}
