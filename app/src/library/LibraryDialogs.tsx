import { useApp } from '../shared/app.ts'
import type { Library } from '../shared/library/libraryEngine.ts'
import type { LibraryGroup } from '../shared/library/libraryView.ts'
import { many } from '../shared/text.ts'
import { CiteDialog } from './CiteDialog.tsx'
import { CitedItemDialog } from './CitedItemDialog.tsx'
import { ConfirmDialog } from './ConfirmDialog.tsx'
import { EntryDialog } from './EntryDialog.tsx'
import { HowToExportDialog } from './HowToExportDialog.tsx'
import { ItemFormDialog } from './ItemFormDialog.tsx'
import type { LibraryDialog } from './libraryContext.ts'
import { NameDialog } from './NameDialog.tsx'
import { RemoveCitationDialog } from './RemoveCitationDialog.tsx'

interface LibraryDialogsProps {
  dialog: LibraryDialog
  library: Library
  group: LibraryGroup
  onGroup: (group: LibraryGroup) => void
  onClose: () => void
}

/** The open window of the Library tab, and what its button does */
export function LibraryDialogs({ dialog, library, group, onGroup, onClose }: LibraryDialogsProps) {
  const { changeLibrary, setLibraryView, say } = useApp()
  const collection = library.collections.some((one) => one.id === group) ? group : ''
  const saved = (item: string, key: string, edited: boolean, wrote: readonly string[]) => {
    setLibraryView((now) => (edited ? { ...now, picked: [item] } : { ...now, group: collection || 'all', words: '', tag: '', picked: [item] }))
    if (!edited) say(`${key} is in your library.`)
    else say(wrote.length ? `Saved. The entry in ${library.file || 'refs.bib'} changed too.` : 'Saved.')
  }
  return (
    <>
      {dialog.kind === 'form' && (
        <ItemFormDialog
          editItem={dialog.editItem}
          initialForm={dialog.initialForm}
          collectionId={collection}
          onSaved={saved}
          onClose={onClose}
        />
      )}

      {dialog.kind === 'cite' && (
        <CiteDialog items={dialog.items} hasPaper={library.has_paper} onClose={onClose} />
      )}

      {dialog.kind === 'removePlace' && (
        <RemoveCitationDialog
          place={dialog.place}
          totalUses={library.places.filter((place) => place.key === dialog.place.key).length}
          bibFile={library.file}
          onClose={onClose}
        />
      )}

      {dialog.kind === 'cited' && (
        <CitedItemDialog items={dialog.items} places={library.places} onClose={onClose} />
      )}

      {dialog.kind === 'entry' && (
        <EntryDialog item={dialog.item} stamp={library.stamp} bibFile={library.file} onClose={onClose} />
      )}

      {dialog.kind === 'how' && <HowToExportDialog onClose={onClose} />}

      {dialog.kind === 'newCollection' && (
        <NameDialog
          title="New collection"
          initial=""
          button="Create"
          taken={library.collections.map((coll) => coll.name)}
          onSave={async (name) => {
            const answer = await changeLibrary('save_collection', { collection: '', name })
            if (!answer) return false
            onGroup(answer.collection)
            say('The collection is ready.')
            return true
          }}
          onClose={onClose}
        />
      )}

      {dialog.kind === 'renameCollection' && (
        <NameDialog
          title="Rename the collection"
          initial={dialog.collection.name}
          button="Rename"
          taken={library.collections.map((coll) => coll.name)}
          onSave={async (name) => {
            const answer = await changeLibrary('save_collection', { collection: dialog.collection.id, name })
            return Boolean(answer)
          }}
          onClose={onClose}
        />
      )}

      {dialog.kind === 'deleteCollection' && (
        <ConfirmDialog
          title={`Delete the collection “${dialog.collection.name}”?`}
          text="Its items stay in your library. Only the collection goes away."
          button="Delete the collection"
          onConfirm={async () => {
            const id = dialog.collection.id
            if (await changeLibrary('remove_collection', { collection: id })) {
              if (group === id) onGroup('all')
              say('The collection is deleted. Undo brings it back.')
            }
          }}
          onClose={onClose}
        />
      )}

      {dialog.kind === 'deleteForever' && (
        <ConfirmDialog
          title={
            dialog.items.length === 1
              ? `Delete ${dialog.items[0].key} for good?`
              : `Delete ${many(dialog.items.length, 'item')} for good?`
          }
          text={
            dialog.items.length === 1
              ? 'The item, its notes and its tags are removed from your library.'
              : 'The items, their notes and their tags are removed from your library.'
          }
          button={dialog.items.length === 1 ? 'Delete it' : 'Delete them'}
          onConfirm={async () => {
            const ids = dialog.items.map((item) => item.id)
            if (await changeLibrary('delete_items', { items: ids })) {
              if (dialog.items.length === 1) say(`${dialog.items[0].key} is deleted.`)
              else say(`${many(dialog.items.length, 'item')} are deleted.`)
            }
          }}
          onClose={onClose}
        />
      )}
    </>
  )
}
