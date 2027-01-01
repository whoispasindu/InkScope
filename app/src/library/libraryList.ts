import type { CitedPlace, LibraryCollection, LibraryItem } from '../shared/library/libraryEngine.ts'
import { COLUMNS, hasWords, type LibraryColumn, type LibraryGroup, type LibraryView } from '../shared/library/libraryView.ts'
import { REFERENCE_KINDS } from '../shared/library/referenceKinds.ts'

/** Fixed height of one row in the virtualized list, in pixels. */
export const ROW_HEIGHT = 30

/** Height of the sticky header row of the list, in pixels. */
export const HEADER_HEIGHT = 28

/** Width of the final column that holds the private-note icon, in pixels. */
export const NOTE_COLUMN_WIDTH = 38

/** Column titles shown in the header and the columns menu. */
export const COLUMN_LABELS: Record<LibraryColumn, string> = {
  title: 'Title',
  by: 'Creator',
  year: 'Year',
  place: 'Publication',
  key: 'Citation key',
  uses: 'In paper',
  kind: 'Kind',
  doi: 'DOI',
}

/** Grid track sizes and minimum pixel widths for each column. */
export const COLUMN_WIDTHS: Record<LibraryColumn, { css: string; min: number }> = {
  title: { css: 'minmax(210px, 1fr)', min: 210 },
  by: { css: '128px', min: 128 },
  year: { css: '58px', min: 58 },
  place: { css: '156px', min: 156 },
  key: { css: '110px', min: 110 },
  uses: { css: '48px', min: 48 },
  kind: { css: '130px', min: 130 },
  doi: { css: '190px', min: 190 },
}

/** Item counts for every built-in group and each collection. */
export interface GroupCounts {
  all: number
  cited: number
  uncited: number
  unfiled: number
  trash: number
  collections: Map<string, number>
}

const BUILTIN_GROUPS = new Set<string>(['all', 'cited', 'uncited', 'unfiled', 'trash', 'repair'])
const COLLATOR = new Intl.Collator(undefined, { numeric: true })

/** Groups all citation places in the paper by citation key, keeping paper order. */
export function placesByKey(places: readonly CitedPlace[]): Map<string, CitedPlace[]> {
  const map = new Map<string, CitedPlace[]>()
  for (const place of places) {
    const list = map.get(place.key)
    if (list) list.push(place)
    else map.set(place.key, [place])
  }
  return map
}

/** True if an item belongs to the chosen group. Trashed items appear only in the Trash. */
export function inGroup(item: LibraryItem, group: LibraryGroup, cited: ReadonlyMap<string, number>): boolean {
  if (group === 'trash') return item.trashed
  if (item.trashed) return false
  if (group === 'all' || group === 'repair') return true
  if (group === 'cited') return (cited.get(item.key) ?? 0) > 0
  if (group === 'uncited') return (cited.get(item.key) ?? 0) === 0
  if (group === 'unfiled') return item.collections.length === 0
  return item.collections.includes(group)
}

/** Counts items for every sidebar group and collection in a single pass. */
export function groupCounts(items: readonly LibraryItem[], cited: ReadonlyMap<string, number>): GroupCounts {
  let all = 0
  let citedCount = 0
  let uncited = 0
  let unfiled = 0
  let trash = 0
  const collections = new Map<string, number>()
  for (const item of items) {
    if (item.trashed) {
      trash += 1
      continue
    }
    all += 1
    if ((cited.get(item.key) ?? 0) > 0) citedCount += 1
    else uncited += 1
    if (item.collections.length === 0) unfiled += 1
    for (const id of item.collections) collections.set(id, (collections.get(id) ?? 0) + 1)
  }
  return { all, cited: citedCount, uncited, unfiled, trash, collections }
}

/** Lists every unique tag from non-trashed items, sorted alphabetically. */
export function allTags(items: readonly LibraryItem[]): string[] {
  const seen = new Set<string>()
  for (const item of items) {
    if (item.trashed) continue
    for (const tag of item.tags) seen.add(tag)
  }
  return [...seen].sort((a, b) => COLLATOR.compare(a, b))
}

/** Filters and sorts library items for the current group, tag, search words and sort order. */
export function visibleItems(
  items: readonly LibraryItem[],
  view: Pick<LibraryView, 'group' | 'tag' | 'words' | 'sort'>,
  cited: ReadonlyMap<string, number>,
): LibraryItem[] {
  const query = view.words.trim()
  const list: LibraryItem[] = []
  for (const item of items) {
    if (!inGroup(item, view.group, cited)) continue
    if (view.tag && !item.tags.includes(view.tag)) continue
    if (query && !hasWords(item, query)) continue
    list.push(item)
  }
  const { sort } = view
  if (!sort) return list
  const dir = sort.down ? -1 : 1
  const col = sort.column
  if (col === 'uses') {
    list.sort((a, b) => ((cited.get(a.key) ?? 0) - (cited.get(b.key) ?? 0)) * dir)
    return list
  }
  if (col === 'kind') {
    list.sort((a, b) => COLLATOR.compare(REFERENCE_KINDS[a.kind].name, REFERENCE_KINDS[b.kind].name) * dir)
    return list
  }
  list.sort((a, b) => COLLATOR.compare(a[col], b[col]) * dir)
  return list
}

/** Returns the enabled columns in display order, hiding wider ones when the list is narrow. */
export function shownColumns(columns: readonly LibraryColumn[], width: number): LibraryColumn[] {
  const enabled = new Set<LibraryColumn>(columns)
  return COLUMNS.filter((col) => {
    if (col !== 'title' && !enabled.has(col)) return false
    if (col === 'place' && width < 790) return false
    if (col === 'key' && width < 620) return false
    if ((col === 'kind' || col === 'doi') && width < 640) return false
    return true
  })
}

/** Computes the CSS grid-template-columns string and minimum pixel width for the active columns. */
export function gridTemplate(columns: readonly LibraryColumn[]): { columns: string; minWidth: number } {
  const tracks = columns.map((col) => COLUMN_WIDTHS[col].css)
  tracks.push(`${NOTE_COLUMN_WIDTH}px`)
  const minWidth = columns.reduce((sum, col) => sum + COLUMN_WIDTHS[col].min, NOTE_COLUMN_WIDTH)
  return { columns: tracks.join(' '), minWidth }
}

/** Keeps only picked item IDs that are still present in the visible rows. */
export function pickedInList(picked: readonly string[], rows: readonly LibraryItem[]): string[] {
  if (!picked.length || !rows.length) return []
  const ids = new Set<string>()
  for (const row of rows) ids.add(row.id)
  return picked.filter((id) => ids.has(id))
}

/** Falls back to 'all' if the active group is a collection that no longer exists. */
export function effectiveGroup(group: LibraryGroup, collections: readonly LibraryCollection[]): LibraryGroup {
  if (BUILTIN_GROUPS.has(group)) return group
  return collections.some((coll) => coll.id === group) ? group : 'all'
}

/** Cycles the sort state of a column: ascending -> descending -> none (reversed first for 'uses'). */
export function nextSort(current: LibraryView['sort'], column: LibraryColumn): LibraryView['sort'] {
  const firstDown = column === 'uses'
  if (!current || current.column !== column) return { column, down: firstDown }
  if (current.down === firstDown) return { column, down: !current.down }
  return null
}
