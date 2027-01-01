import { useState } from 'react'
import { useApp } from '../shared/app.ts'
import { Fold } from '../shared/controls.tsx'
import { askApp } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import type { LibraryItem } from '../shared/library/libraryEngine.ts'
import { REFERENCE_KINDS } from '../shared/library/referenceKinds.ts'

/** Info section of the details panel: authors, publication, volume/issue/pages/year, DOI and citation key. */
export function ItemInfo({ item, placesCount }: { item: LibraryItem; placesCount: number }) {
  const { attempt } = useApp()
  const [allNames, setAllNames] = useState(false)

  const { authors } = item
  const showAll = allNames || authors.length < 4
  const shownAuthors = showAll ? authors : authors.slice(0, 2)
  const placeLabel = REFERENCE_KINDS[item.kind].place

  const extraFacts: readonly (readonly [string, string])[] = [
    ['Volume', item.volume],
    ['Issue', item.number],
    ['Pages', item.pages],
    ['Year', item.year],
  ].filter((pair): pair is [string, string] => Boolean(pair[1]))

  return (
    <Fold title="Info">
      <div className="library-facts">
        {shownAuthors.map((name, index) => (
          <div key={`${index}-${name}`} className="library-fact">
            <span className="library-fact-key">{index === 0 ? (authors.length > 1 ? 'Authors' : 'Author') : ''}</span>
            <span className="library-fact-val">{name}</span>
          </div>
        ))}
        {authors.length > 3 && (
          <div className="library-fact">
            <span className="library-fact-key" />
            <button className="library-fact-link" onClick={() => setAllNames(!allNames)}>
              {showAll ? 'Show fewer' : `+ ${authors.length - 2} more`}
            </button>
          </div>
        )}
        {item.place && (
          <div className="library-fact">
            <span className="library-fact-key">{placeLabel}</span>
            <span className={item.kind === 'article' ? 'library-fact-val italic' : 'library-fact-val'}>{item.place}</span>
          </div>
        )}
        {extraFacts.map(([label, value]) => (
          <div key={label} className="library-fact">
            <span className="library-fact-key">{label}</span>
            <span className="library-fact-val">{value}</span>
          </div>
        ))}
        {item.doi && (
          <div className="library-fact">
            <span className="library-fact-key">DOI</span>
            <button
              className="library-fact-link"
              title="Open in the browser"
              onClick={() => void attempt(() => askApp('openDoi', item.doi))}
            >
              {item.doi}
            </button>
          </div>
        )}
        <div className="library-fact">
          <span className="library-fact-key">Citation key</span>
          <span className="library-fact-keyval">
            <span className="cite-key">{item.key}</span>
            {placesCount > 0 && (
              <span
                className="library-lock-icon"
                title="Your paper uses this key, so it cannot change"
                role="img"
                aria-label="Your paper uses this key, so it cannot change"
              >
                <Icon name="lock" size={14} />
              </span>
            )}
          </span>
        </div>
      </div>
    </Fold>
  )
}
