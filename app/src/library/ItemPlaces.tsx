import { useApp } from '../shared/app.ts'
import { Fold } from '../shared/controls.tsx'
import type { CitedPlace } from '../shared/library/libraryEngine.ts'
import { many } from '../shared/text.ts'
import { useLibraryContext } from './libraryContext.ts'

/** In-the-paper section of the details panel showing every sentence that cites this item. */
export function ItemPlaces({ places }: { places: readonly CitedPlace[] }) {
  const { openPaperFile } = useApp()
  const { openRemovePlace } = useLibraryContext()
  const heading = places.length ? `In the paper, ${many(places.length, 'place')}` : 'In the paper'

  return (
    <Fold title={heading}>
      {places.map((place) => (
        <div key={`${place.file}:${place.at}:${place.key}`} className="library-place-card">
          <div className="library-place-sent cite-sentence">
            <span>{place.before}</span>
            <span className="here">[{place.key}]</span>
            <span>{place.after}</span>
          </div>
          <div className="library-place-foot">
            <span className="cut" title={place.part ? `In the part ${place.part}` : undefined}>
              {place.file}, line {place.line}
            </span>
            <button className="library-link-btn" onClick={() => openPaperFile(place.file, place.line)}>
              Show
            </button>
            <button className="library-link-btn" onClick={() => openRemovePlace(place)}>
              Remove…
            </button>
          </div>
        </div>
      ))}
      {places.length === 0 && <p className="library-muted">Not cited yet.</p>}
    </Fold>
  )
}
