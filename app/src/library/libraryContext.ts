import { createContext, useContext } from 'react'
import type { CitedPlace, ItemForm, Library, LibraryCollection, LibraryItem } from '../shared/library/libraryEngine.ts'
import type { LibraryColumn, LibraryGroup, LibraryView } from '../shared/library/libraryView.ts'
import type { GroupCounts } from './libraryList.ts'

/** The small window that is open */
export type LibraryDialog =
  | { kind: 'form'; editItem: LibraryItem | null; initialForm?: Partial<ItemForm> }
  | { kind: 'cite'; items: LibraryItem[] }
  | { kind: 'removePlace'; place: CitedPlace }
  | { kind: 'cited'; items: LibraryItem[] }
  | { kind: 'entry'; item: LibraryItem }
  | { kind: 'how' }
  | { kind: 'newCollection' }
  | { kind: 'renameCollection'; collection: LibraryCollection }
  | { kind: 'deleteCollection'; collection: LibraryCollection }
  | { kind: 'deleteForever'; items: LibraryItem[] }

/** Shared data and actions for all parts of the Library tab. */
export interface LibraryState {
  library: Library
  view: LibraryView
  group: LibraryGroup
  rows: LibraryItem[]
  pickedIds: string[]
  pickedItems: LibraryItem[]
  counts: GroupCounts
  placesMap: Map<string, CitedPlace[]>
  placeCounts: Map<string, number>
  tags: string[]
  goGroup: (group: LibraryGroup) => void
  toggleTag: (tag: string) => void
  setWords: (words: string) => void
  setSort: (sort: LibraryView['sort']) => void
  toggleColumn: (column: LibraryColumn) => void
  setPicked: (ids: string[]) => void
  clearFilters: () => void
  openNewItem: (start?: Partial<ItemForm>) => void
  openEditItem: (item: LibraryItem, form?: ItemForm) => void
  openCite: (items: LibraryItem[]) => void
  openRemovePlace: (place: CitedPlace) => void
  openEntry: (item: LibraryItem) => void
  openNewCollection: () => void
  openRenameCollection: (collection: LibraryCollection) => void
  openDeleteCollection: (collection: LibraryCollection) => void
  openImportFile: () => void
  openImportAgain: () => void
  openHowToExport: () => void
  moveToTrash: (items: LibraryItem[]) => void
  restoreItems: (items: LibraryItem[]) => void
  deleteForGood: (items: LibraryItem[]) => void
}

/** Context holding the current Library tab state and screen actions. */
export const LibraryContext = createContext<LibraryState | null>(null)

/** Reads the Library tab context inside LibraryScreen. */
export function useLibraryContext(): LibraryState {
  const value = useContext(LibraryContext)
  if (!value) throw new Error('This part is used outside LibraryScreen.')
  return value
}
