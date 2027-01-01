import type { ChosenFile } from '../engine.ts'
import type { ItemForm, LibraryItem } from './libraryEngine.ts'

/** The columns of the list. The title is always there. */
export const COLUMNS = ['title', 'by', 'year', 'place', 'key', 'uses', 'kind', 'doi'] as const
export type LibraryColumn = (typeof COLUMNS)[number]

/** What the list shows: everything, a group that InkScope makes, or a collection by its ID */
export type LibraryGroup = 'all' | 'cited' | 'uncited' | 'unfiled' | 'trash' | 'repair' | (string & {})

export interface LibraryView {
  group: LibraryGroup
  /** Only items with this tag, or empty */
  tag: string
  words: string
  /** Null for the order in which the items came */
  sort: { column: LibraryColumn; down: boolean } | null
  columns: readonly LibraryColumn[]
  /** The IDs of the chosen items. The last one is where the keys start. */
  picked: readonly string[]
}

export const FIRST_VIEW: LibraryView = { group: 'all', tag: '', words: '', sort: null, columns: ['title', 'by', 'year', 'place', 'key', 'uses'], picked: [] }

/** What another page can open on the Library tab: the review of a .bib file, or the form for a new item */
export type LibraryStart = { file: ChosenFile } | { form: Partial<ItemForm> }

export const isReferenceFile = (name: string) => /\.bib(?:tex)?$/i.test(name)

/** True if every word is somewhere in the item. Notes and tags count too. */
export function hasWords(item: LibraryItem, words: string): boolean {
  const wanted = words.trim().toLowerCase().split(/\s+/)
  const text = [item.title, ...item.authors, item.by, item.place, item.year, item.key, item.doi, item.note, ...item.tags].join(' ').toLowerCase()
  return wanted.every((word) => text.includes(word))
}

/** How often each key is cited */
export function countKeys(places: readonly { key: string }[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const { key } of places) counts.set(key, (counts.get(key) ?? 0) + 1)
  return counts
}

/** “Sun et al., Nature, 2012” */
export const aboutItem = ({ by, place, year }: Pick<LibraryItem, 'by' | 'place' | 'year'>) => [by, place, year].filter(Boolean).join(', ')
