import { useRef } from 'react'
import { useApp } from '../shared/app.ts'
import { Fold, MenuButton, type MenuItem } from '../shared/controls.tsx'
import { Icon } from '../shared/Icon.tsx'
import type { IconName } from '../shared/iconPaths.ts'
import { askLibrary, type LibraryItem } from '../shared/library/libraryEngine.ts'
import { REFERENCE_KINDS } from '../shared/library/referenceKinds.ts'
import { useAnswer } from '../shared/useAnswer.ts'
import { useCopyText } from '../shared/useCopyText.ts'
import { ItemCollections } from './ItemCollections.tsx'
import { ItemInfo } from './ItemInfo.tsx'
import { ItemNotes } from './ItemNotes.tsx'
import { ItemPlaces } from './ItemPlaces.tsx'
import { ItemTags } from './ItemTags.tsx'
import { useLibraryContext } from './libraryContext.ts'
import { SeveralItems } from './SeveralItems.tsx'

const RAIL: readonly (readonly [string, IconName, string])[] = [
  ['Info', 'info', 'info'],
  ['In the paper', 'quote', 'paper'],
  ['Abstract', 'paragraph', 'abstract'],
  ['Private notes', 'note', 'notes'],
  ['Tags', 'tags', 'tags'],
  ['Collections', 'folder', 'colls'],
]

/** Right details panel showing nothing, multi-selection actions, or full details of one item. */
export function ItemPanel() {
  const { rows, pickedItems } = useLibraryContext()

  return (
    <aside className="panel library-details" aria-label="Details">
      {pickedItems.length === 0 && (
        <p className="library-panel-empty">{rows.length ? 'Select an item to see its details.' : 'Nothing is selected.'}</p>
      )}
      {pickedItems.length > 1 && <SeveralItems items={pickedItems} />}
      {pickedItems.length === 1 && <SingleItem item={pickedItems[0]} />}
    </aside>
  )
}

function SingleItem({ item }: { item: LibraryItem }) {
  const { attempt } = useApp()
  const { library, placesMap, openEditItem, openCite, openEntry, moveToTrash, restoreItems, deleteForGood } = useLibraryContext()
  const copyText = useCopyText()
  const scrollRef = useRef<HTMLDivElement>(null)

  const { value, busy } = useAnswer(`${item.id}\0${library.stamp}`, (signal) =>
    askLibrary('library_item', { item: item.id }, signal),
  )
  const details = value && value.id === item.id ? value : null
  const places = placesMap.get(item.key) ?? []
  const kind = REFERENCE_KINDS[item.kind]

  const copyReference = async () => {
    const info = details ?? (await attempt(() => askLibrary('library_item', { item: item.id })))
    if (info) copyText(info.printed, 'The reference is copied.')
  }

  const menuItems: MenuItem[] = [
    { text: 'Copy as a reference', run: () => void copyReference() },
    { text: 'Copy the key', run: () => copyText(item.key, `${item.key} is copied.`) },
    { text: 'Show the BibTeX entry', run: () => openEntry(item) },
    item.trashed
      ? { text: 'Put it back', run: () => restoreItems([item]) }
      : { text: 'Move to the Trash', run: () => moveToTrash([item]) },
  ]

  const scrollTo = (part: string) => {
    const box = scrollRef.current
    const target = box?.querySelector<HTMLElement>(`[data-part="${part}"]`)
    if (box && target) box.scrollTop = target.offsetTop - box.offsetTop
  }

  return (
    <>
      <div className="library-details-body">
        <div ref={scrollRef} tabIndex={0} role="region" aria-label="Details of this item" className="library-details-scroll">
          <div className="library-details-head">
            <div className="library-details-kind">
              <Icon name={kind.icon} size={16} color="var(--link)" />
              <span className="cut">{kind.name}</span>
              <button
                className="tool library-head-tool"
                title="Edit this item"
                aria-label="Edit this item"
                onClick={() => openEditItem(item, details?.form)}
              >
                <Icon name="pen" size={17} />
              </button>
              <MenuButton
                right
                className="tool library-head-tool"
                title="More for this item"
                label="More for this item"
                items={menuItems}
              >
                <Icon name="more" size={17} />
              </MenuButton>
            </div>
            <h2>{item.title}</h2>
          </div>

          <div data-part="info">
            <ItemInfo key={item.id} item={item} placesCount={places.length} />
          </div>
          <div data-part="paper">
            <ItemPlaces places={places} />
          </div>
          <div data-part="abstract">
            <Fold title="Abstract">
              {!details && busy ? (
                <p className="library-muted">Reading…</p>
              ) : details?.abstract ? (
                <p className="library-abstract">{details.abstract}</p>
              ) : (
                <button className="library-link-btn library-add-abs" onClick={() => openEditItem(item, details?.form)}>
                  Add an abstract
                </button>
              )}
            </Fold>
          </div>
          <div data-part="notes">
            <ItemNotes key={item.id} item={item} />
          </div>
          <div data-part="tags">
            <ItemTags key={item.id} item={item} />
          </div>
          <div data-part="colls">
            <ItemCollections item={item} />
          </div>
        </div>

        <div role="toolbar" aria-label="Go to a part" aria-orientation="vertical" className="library-rail">
          {RAIL.map(([label, icon, part]) => (
            <button key={part} className="tool" title={label} aria-label={label} onClick={() => scrollTo(part)}>
              <Icon name={icon} />
            </button>
          ))}
        </div>
      </div>

      <div className="library-details-foot">
        {!item.trashed ? (
          <button className="main library-panel-btn" onClick={() => openCite([item])}>
            <Icon name="quote" size={17} />
            Cite in the paper…
          </button>
        ) : (
          <div className="library-trash-acts">
            <button className="main library-panel-btn" onClick={() => restoreItems([item])}>
              Put it back
            </button>
            <button className="box library-panel-btn" onClick={() => deleteForGood([item])}>
              Delete for good…
            </button>
          </div>
        )}
      </div>
    </>
  )
}
