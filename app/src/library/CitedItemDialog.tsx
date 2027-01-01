import { useApp } from '../shared/app.ts'
import { Dialog } from '../shared/controls.tsx'
import type { CitedPlace, LibraryItem } from '../shared/library/libraryEngine.ts'
import { joinWords, many } from '../shared/text.ts'

interface CitedItemDialogProps {
  items: readonly LibraryItem[]
  /** All places of the paper */
  places: readonly CitedPlace[]
  onClose: () => void
}

/** Explains why cited items cannot move to the Trash and links to each citation place. */
export function CitedItemDialog({ items, places: all, onClose }: CitedItemDialogProps) {
  const { openPaperFile } = useApp()
  const title =
    items.length === 1
      ? `${items[0].key} is cited in your paper`
      : `${joinWords(items.slice(0, 3).map((item) => item.key))}${items.length > 3 ? ` and ${many(items.length - 3, 'other')}` : ''} are cited in your paper`
  const places = all.filter((place) => items.some((item) => item.key === place.key))

  return (
    <Dialog title={title} width={560} onClose={onClose}>
      <p className="library-dialog-lead">An item that your paper cites cannot go to the Trash. Remove these citations first.</p>
      <div className="library-held-list">
        {places.map((place) => (
          <div key={`${place.file}:${place.at}:${place.key}`} className="library-held-row">
            <div className="library-held-text cite-sentence">
              <span className="library-muted" title={place.part ? `In the part ${place.part}` : undefined}>
                {place.file}, line {place.line}
              </span>
              <br />
              <span>{place.before}</span>
              <span className="here">[{place.key}]</span>
              <span>{place.after}</span>
            </div>
            <button
              className="library-link-btn"
              onClick={() => {
                onClose()
                openPaperFile(place.file, place.line)
              }}
            >
              Show
            </button>
          </div>
        ))}
      </div>
      <div className="foot">
        <button className="main" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  )
}
