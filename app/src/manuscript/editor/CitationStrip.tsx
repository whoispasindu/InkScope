import { useApp } from '../../shared/app.ts'
import type { CitedKey, Source } from './paperIndex.ts'

interface CitationStripProps {
  citation: { key: string; from: number }
  file: string
  citations: readonly CitedKey[]
  /** The entries of the .bib files that the text uses */
  cited: readonly Source[]
  onGo: (place: CitedKey) => void
  onRemove: () => void
}

/** What the citation at the cursor is, where else it stands, and a button that takes it away here */
export function CitationStrip({ citation: { key, from }, file, citations, cited, onGo, onRemove }: CitationStripProps) {
  const { library } = useApp()
  if (key === '*') return null
  const item = library?.items.find((one) => one.key === key && !one.trashed)
  const entry = cited.find((source) => source.key === key)
  const places = citations.filter((place) => place.key === key)
  const now = places.findIndex((place) => place.file === file && place.from === from)
  const next = places[(now + 1) % places.length]
  const work = item ? `${[item.by, item.year].filter(Boolean).join(', ')}. ${item.title}` : entry && [entry.author, entry.year, entry.title].filter(Boolean).join(', ')
  return (
    <div className="write-citation">
      <span className="cite-key">{key}</span>
      <span className={work || !library ? 'cut' : 'cut wrong'} title={work}>{work || (library ? 'This key is not in your library.' : '')}</span>
      {places.length > 1 && now >= 0 ? <button title="Go to the next place" onClick={() => onGo(next)}>Place {now + 1} of {places.length}</button> : <span>In 1 place</span>}
      <button onClick={onRemove}>Remove here</button>
    </div>
  )
}
