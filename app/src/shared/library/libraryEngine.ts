/** The references of the project, as the screens see them. The app checks every request again in `electron/libraryRequests.js`. */
import { runJob, type Changed, type Project } from '../engine.ts'

export type ReferenceKind = 'article' | 'book' | 'incollection' | 'inproceedings' | 'phdthesis' | 'techreport' | 'misc'

/** One row of the library. All texts are without LaTeX. */
export interface LibraryItem {
  id: string
  key: string
  kind: ReferenceKind
  title: string
  /** Such as “Sun et al.” */
  by: string
  authors: string[]
  year: string
  /** The journal, the publisher, the university, … */
  place: string
  volume: string
  number: string
  pages: string
  doi: string
  note: string
  tags: string[]
  /** IDs of collections */
  collections: string[]
  trashed: boolean
}

export interface LibraryCollection {
  id: string
  name: string
}

/** One citation in the paper. `file`, `at` and `stamp` find it again. */
export interface CitedPlace {
  key: string
  file: string
  line: number
  /** The heading above it, or empty */
  part: string
  before: string
  after: string
  /** All keys in the same brackets */
  group: string[]
  at: number
  stamp: string
}

interface EntryTwice {
  file: string
  line: number
  last_line: number
  at: number
  lines: { text: string; differs: boolean }[]
}

/** A citation that does not work in the PDF */
export type Repair =
  | {
      /** `lost`: no item has this key. `typo`: one has nearly this key. `absent`: the item is there, but refs.bib has no entry of it. */
      kind: 'lost' | 'typo' | 'absent'
      key: string
      place: CitedPlace
      places: number
      meant: { key: string; title: string; item: string } | null
    }
  | { kind: 'twice'; key: string; entries: [EntryTwice, EntryTwice] }

export interface Library {
  stamp: number
  project: Project
  /** Why the paper cannot be read, or empty */
  problem: string
  has_paper: boolean
  /** The .bib file of the paper */
  file: string
  items: LibraryItem[]
  collections: LibraryCollection[]
  /** In the order of the paper */
  places: CitedPlace[]
  repairs: Repair[]
  /** The last one first */
  imports: { name: string; at: string }[]
}

/** The fields of an item as a person types them. Authors have semicolons between them. */
export type ItemForm = Record<'title' | 'authors' | 'place' | 'year' | 'volume' | 'number' | 'pages' | 'doi' | 'key' | 'abstract', string> & { kind: ReferenceKind }

export interface ItemDetails {
  id: string
  abstract: string
  form: ItemForm
  /** One line for a list of references */
  printed: string
  entry: string
  /** The .bib file of the paper that has this entry, or empty */
  file: string
}

export interface ItemCheck {
  wrong: Partial<Record<keyof ItemForm, string>>
  /** The key, also if InkScope made it */
  key: string
  /** How many places of the paper cite it */
  uses: number
  /** What changes in refs.bib */
  lines: { sign: '+' | '−'; text: string }[]
  file: string
}

export type ImportGroup = 'ask' | 'new' | 'gone' | 'same' | 'bad'
export type ImportWay = 'same' | 'new' | 'skip' | 'mine' | 'file' | 'bad'

export interface ImportRow {
  id: string
  key: string
  title: string
  by: string
  head: string
  text: string
  note: string
  /** The user can leave it out. `on` is false if it is left out at first. */
  can: boolean
  on: boolean
  facts: { name: string; mine: string; file: string; differs: boolean }[]
  /** The first one is used if the user chooses nothing. `what` is for the list, and `changes` says if something is added or changed. */
  ways: { id: ImportWay; title: string; text: string; what: string; key: string; changes: boolean }[]
  /** The same change goes into refs.bib. */
  in_paper: boolean
  /** The lines of an entry that cannot be read */
  lines: { number: number; text: string; wrong: boolean }[]
}

export interface ImportReview {
  name: string
  again: boolean
  /** When a file with this name was imported last */
  at: string
  count: number
  /** How many entries are the same as at the last import */
  same: number
  groups: { id: ImportGroup; rows: ImportRow[] }[]
  stamp: string
}

export interface PlaceToCite {
  before: string
  after: string
  line: number
  /** The keys that are new at this place */
  keys: string[]
  /** There is a citation already, so they go into its brackets. */
  joins: boolean
  already: boolean
  /** The keys that get an entry in `file` */
  entries: string[]
  file: string
  /** The paper has no list of references yet, so it gets one. */
  adds_list: boolean
}

/** `wrote` has the text files of the paper that changed. */
export type ChangedLibrary = Changed & { wrote: string[] }

type OneCitation = { file: string; at: number; stamp: string }

export type ItemChange = 'trash' | 'restore' | 'note' | 'add_tag' | 'remove_tag' | 'add_collection' | 'remove_collection'

export interface LibraryRequests {
  library: [object, Library]
  library_item: [{ item: string }, ItemDetails]
  /** An empty `item` is a new one. */
  check_item: [{ item: string; form: ItemForm }, ItemCheck]
  save_item: [{ item: string; form: ItemForm; collection: string }, ChangedLibrary & { item: string; key: string }]
  /** `value` is the note, the tag or the ID of the collection. */
  change_items: [{ items: string[]; what: ItemChange; value: string }, ChangedLibrary]
  /** Only for items in the Trash */
  delete_items: [{ items: string[] }, ChangedLibrary]
  save_collection: [{ collection: string; name: string }, ChangedLibrary & { collection: string }]
  remove_collection: [{ collection: string }, ChangedLibrary]
  review_import: [{ file: string }, ImportReview]
  import_references: [
    { file: string; stamp: string; ways: Record<string, ImportWay>; left_out: string[]; collection: string; with_tags: boolean },
    ChangedLibrary & { items: string[]; added: number; changed: number },
  ]
  /** `at` is the place of the cursor in the text of this file. */
  look_at_place: [{ items: string[]; file: string; at: number }, PlaceToCite]
  cite_items: [{ items: string[]; file: string; at: number }, ChangedLibrary & { line: number }]
  /** Before the editor writes a citation itself */
  add_entries: [{ items: string[] }, { wrote: string[]; keys: string[] }]
  /** How the editor changes its text to cite `items`, or to take the key `remove` away. Null if nothing changes. */
  citation_edit: [{ file: string; text: string; at: number; items: string[]; remove: string }, { from: number; to: number; insert: string } | null]
  remove_citation: [OneCitation, ChangedLibrary]
  change_citation: [OneCitation & { item: string }, ChangedLibrary]
  /** Takes out the entry that starts at `at`. */
  keep_entry: [{ file: string; at: number; key: string }, ChangedLibrary]
}

/** Requests that change the library or the paper and answer with the new project */
export type LibraryChange = { [K in keyof LibraryRequests]: LibraryRequests[K][1] extends ChangedLibrary ? K : never }[keyof LibraryRequests]

export const askLibrary = <K extends keyof LibraryRequests>(operation: K, values: LibraryRequests[K][0], signal?: AbortSignal) =>
  runJob<LibraryRequests[K][1], never>((job) => window.inkscope.askLibrary(operation, values, job), { signal })
