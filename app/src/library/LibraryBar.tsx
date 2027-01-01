import { MenuButton } from '../shared/controls.tsx'
import { Icon } from '../shared/Icon.tsx'
import type { IconName } from '../shared/iconPaths.ts'
import type { LibraryGroup } from '../shared/library/libraryView.ts'
import { whole } from '../shared/text.ts'
import { useLibraryContext } from './libraryContext.ts'
import { TagList } from './TagList.tsx'

const BUILTIN_GROUPS: readonly (readonly [LibraryGroup, string, IconName])[] = [
  ['cited', 'Cited in the paper', 'quote'],
  ['uncited', 'Not cited', 'paragraph'],
  ['unfiled', 'In no collection', 'archive'],
  ['trash', 'Trash', 'trash'],
]

/** Left sidebar of the Library tab: collections, built-in groups and tags. */
export function LibraryBar({ onHide, onDone }: { onHide: () => void; onDone: () => void }) {
  const { library, group, counts, goGroup, openNewCollection, openRenameCollection, openDeleteCollection } = useLibraryContext()

  const pick = (next: LibraryGroup) => {
    goGroup(next)
    onDone()
  }

  const countOf = (id: LibraryGroup): number => {
    if (id === 'cited') return counts.cited
    if (id === 'uncited') return counts.uncited
    if (id === 'unfiled') return counts.unfiled
    if (id === 'trash') return counts.trash
    return 0
  }

  return (
    <nav className="sidebar" aria-label="Library">
      <div className="sidebar-head">
        <h2>Collections</h2>
        <button className="tool" title="New collection" aria-label="New collection" onClick={openNewCollection}>
          <Icon name="newFolder" />
        </button>
        <button className="tool" title="Hide collections" aria-label="Hide collections" onClick={onHide}>
          <Icon name="leftPanel" />
        </button>
      </div>
      <div className="library-nav-scroll">
        <button className="leaf library-nav-root" aria-current={group === 'all' ? 'true' : undefined} onClick={() => pick('all')}>
          <Icon name="library" />
          <span className="cut">My library</span>
          <span className="library-nav-count">{whole(counts.all)}</span>
        </button>
        {library.collections.map((coll) => {
          const on = group === coll.id
          const n = counts.collections.get(coll.id) ?? 0
          return (
            <div key={coll.id} className="library-nav-row">
              <button
                className={on ? 'leaf library-nav-coll active' : 'leaf library-nav-coll'}
                aria-current={on ? 'true' : undefined}
                title={coll.name}
                onClick={() => pick(coll.id)}
              >
                <Icon name="folder" size={17} />
                <span className="cut">{coll.name}</span>
                {n > 0 && <span className="library-nav-count">{whole(n)}</span>}
              </button>
              {on && (
                <div className="library-nav-more">
                  <MenuButton
                    right
                    className="tool library-nav-more-btn"
                    title="Change this collection"
                    label="Change this collection"
                    items={[
                      { text: 'Rename…', run: () => openRenameCollection(coll) },
                      { text: 'Delete this collection…', run: () => openDeleteCollection(coll) },
                    ]}
                  >
                    <Icon name="more" size={17} />
                  </MenuButton>
                </div>
              )}
            </div>
          )
        })}
        <div className="library-nav-sep" />
        {BUILTIN_GROUPS.map(([id, label, icon]) => {
          const n = countOf(id)
          return (
            <button key={id} className="leaf library-nav-kind" aria-current={group === id ? 'true' : undefined} onClick={() => pick(id)}>
              <Icon name={icon} size={17} />
              <span className="cut">{label}</span>
              {n > 0 && <span className="library-nav-count">{whole(n)}</span>}
            </button>
          )
        })}
        {library.repairs.length > 0 && (
          <button
            className="leaf library-nav-kind library-nav-repair"
            aria-current={group === 'repair' ? 'true' : undefined}
            onClick={() => pick('repair')}
          >
            <Icon name="tools" size={17} />
            <span className="cut">To repair</span>
            <span className="library-nav-count">{whole(library.repairs.length)}</span>
          </button>
        )}
      </div>
      <TagList onDone={onDone} />
    </nav>
  )
}
