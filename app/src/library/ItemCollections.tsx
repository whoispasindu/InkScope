import { useApp } from '../shared/app.ts'
import { Fold } from '../shared/controls.tsx'
import { Icon } from '../shared/Icon.tsx'
import type { LibraryItem } from '../shared/library/libraryEngine.ts'
import { useLibraryContext } from './libraryContext.ts'

/** Collections section of the details panel with checkboxes to assign or remove the item. */
export function ItemCollections({ item }: { item: LibraryItem }) {
  const { changeLibrary } = useApp()
  const { library } = useLibraryContext()

  const toggle = (collectionId: string, on: boolean) => {
    void changeLibrary('change_items', {
      items: [item.id],
      what: on ? 'remove_collection' : 'add_collection',
      value: collectionId,
    })
  }

  return (
    <Fold title="Collections">
      {library.collections.length === 0 ? (
        <p className="library-muted">No collections yet.</p>
      ) : (
        <div className="library-coll-checks">
          {library.collections.map((coll) => {
            const on = item.collections.includes(coll.id)
            return (
              <button
                key={coll.id}
                role="checkbox"
                aria-checked={on}
                className="library-coll-check"
                onClick={() => toggle(coll.id, on)}
              >
                <span className={on ? 'library-check-box on' : 'library-check-box'} aria-hidden="true">
                  <Icon name="tick" size={13} />
                </span>
                <span className="cut">{coll.name}</span>
              </button>
            )
          })}
        </div>
      )}
    </Fold>
  )
}
