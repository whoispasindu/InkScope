import { useApp } from '../shared/app.ts'
import { MenuButton, type MenuItem } from '../shared/controls.tsx'
import { Icon } from '../shared/Icon.tsx'
import type { LibraryItem } from '../shared/library/libraryEngine.ts'
import { many, whole } from '../shared/text.ts'
import { useLibraryContext } from './libraryContext.ts'

/** Details panel view when more than one reference is selected. */
export function SeveralItems({ items }: { items: readonly LibraryItem[] }) {
  const { changeLibrary, say } = useApp()
  const { library, group, openCite, moveToTrash, restoreItems, deleteForGood } = useLibraryContext()
  const inTrash = group === 'trash' || items.every((item) => item.trashed)
  const shown = items.slice(0, 6)
  const extra = items.length - shown.length

  const addToCollection = async (collectionId: string, name: string) => {
    const ids = items.map((item) => item.id)
    if (await changeLibrary('change_items', { items: ids, what: 'add_collection', value: collectionId })) {
      say(`${many(ids.length, 'item')} are in ${name}.`)
    }
  }

  const collItems: MenuItem[] = library.collections.length
    ? library.collections.map((coll) => ({ text: coll.name, run: () => void addToCollection(coll.id, coll.name) }))
    : [{ text: 'No collections yet', off: true, run: () => {} }]

  return (
    <div className="library-several">
      <h2>{whole(items.length)} items selected</h2>
      <div className="library-several-list">
        {shown.map((item) => (
          <div key={item.id} className="library-several-row">
            <strong>{item.key}</strong>
            <span className="library-muted">{item.title}</span>
          </div>
        ))}
        {extra > 0 && <div className="library-several-row library-muted">+ {whole(extra)} more</div>}
      </div>
      <div className="rows library-several-acts">
        {!inTrash ? (
          <>
            <button className="main library-panel-btn" onClick={() => openCite([...items])}>
              Cite them together…
            </button>
            <MenuButton right className="box library-panel-btn" items={collItems}>
              Put them in a collection
              <Icon name="down" size={14} />
            </MenuButton>
            <button className="box library-panel-btn" onClick={() => moveToTrash([...items])}>
              Move them to the Trash
            </button>
          </>
        ) : (
          <>
            <button className="main library-panel-btn" onClick={() => restoreItems([...items])}>
              Put them back
            </button>
            <button className="box library-panel-btn" onClick={() => deleteForGood([...items])}>
              Delete for good…
            </button>
          </>
        )}
      </div>
    </div>
  )
}
