import type { IconName } from '../../shared/iconPaths.ts'
import type { ImportGroup, ImportReview, ImportRow, ImportWay } from '../../shared/library/libraryEngine.ts'
import { many, whole } from '../../shared/text.ts'

/** Fixed height of a group heading in the virtualized review list, in pixels. */
export const HEAD_HEIGHT = 33
/** Fixed height of an entry row in the virtualized review list, in pixels. */
export const ROW_HEIGHT = 46

/** One visible line in the review list: either a group heading or an entry row, with its vertical position. */
export type ReviewLine =
  | { kind: 'head'; id: string; group: ImportGroup | 'quiet'; title: string; count: string; top: number; height: number }
  | { kind: 'row'; id: string; group: ImportGroup; row: ImportRow; top: number; height: number }

/** Icon, color token and title for each group heading in the import review. */
export function groupHeading(group: ImportGroup | 'quiet', again: boolean): { icon: IconName; color: string; title: string } {
  switch (group) {
    case 'ask':
      return { icon: again ? 'swap' : 'warn', color: 'var(--text-warn)', title: again ? 'Changed in the file' : 'Please check' }
    case 'new':
      return { icon: 'plus', color: 'var(--link)', title: 'New' }
    case 'gone':
      return { icon: 'archive', color: 'var(--text-faint)', title: 'No longer in the file' }
    case 'same':
      return { icon: 'okay', color: 'var(--icon-table)', title: 'Already in your library' }
    case 'bad':
      return { icon: 'close', color: 'var(--text-bad)', title: 'Cannot be read' }
    case 'quiet':
      return { icon: 'okay', color: 'var(--icon-table)', title: 'No change' }
  }
}

/** The active way for a row, falling back to its first way. */
export function chosenWay(row: ImportRow, ways: Readonly<Record<string, ImportWay>>): ImportRow['ways'][number] | undefined {
  const picked = ways[row.id]
  return (picked && row.ways.find((way) => way.id === picked)) || row.ways[0]
}

/** True when a row is included in the import (either cannot be left out or is still ticked). */
export function isRowIncluded(row: ImportRow, leftOut: ReadonlySet<string>): boolean {
  return !row.can || !leftOut.has(row.id)
}

/** Short label shown in the list for what will happen to a row. */
export function rowWhat(row: ImportRow, ways: Readonly<Record<string, ImportWay>>, leftOut: ReadonlySet<string>): string {
  if (!isRowIncluded(row, leftOut)) return 'Left out'
  return chosenWay(row, ways)?.what ?? ''
}

/** Set of row IDs that start unticked because `on` is false. */
export function initialLeftOut(review: ImportReview): Set<string> {
  const out = new Set<string>()
  for (const group of review.groups) {
    for (const row of group.rows) {
      if (row.can && !row.on) out.add(row.id)
    }
  }
  return out
}

/** Only the rows where the user chose a way other than the first one. */
export function changedWays(review: ImportReview, ways: Readonly<Record<string, ImportWay>>): Record<string, ImportWay> {
  const result: Record<string, ImportWay> = {}
  for (const group of review.groups) {
    for (const row of group.rows) {
      const picked = ways[row.id]
      if (!picked || picked === 'bad' || row.ways.length < 2 || picked === row.ways[0].id) continue
      if (row.ways.some((way) => way.id === picked)) result[row.id] = picked
    }
  }
  return result
}

/** How many rows will be added or updated in the library. */
export function countChanges(review: ImportReview, ways: Readonly<Record<string, ImportWay>>, leftOut: ReadonlySet<string>): number {
  let count = 0
  for (const group of review.groups) {
    for (const row of group.rows) {
      if (isRowIncluded(row, leftOut) && chosenWay(row, ways)?.changes) count++
    }
  }
  return count
}

/** The reassurance sentence in the footer explaining what happens to the paper and its .bib file. */
export function paperNote(review: ImportReview, ways: Readonly<Record<string, ImportWay>>, leftOut: ReadonlySet<string>, bibFile: string): string {
  const file = bibFile || 'refs.bib'
  if (!review.again) return `Your paper and ${file} stay as they are.`
  let inPaper = 0
  for (const group of review.groups) {
    for (const row of group.rows) {
      if (row.in_paper && isRowIncluded(row, leftOut) && chosenWay(row, ways)?.changes) inPaper++
    }
  }
  if (inPaper === 0) return `Your paper and ${file} stay as they are. No key changes.`
  if (inPaper === 1) return `In ${file} only the entry of 1 cited item changes. No key changes.`
  return `In ${file} only the entries of ${whole(inPaper)} cited items change. No key changes.`
}

/** Starting name for the new collection, taken from the file name without its .bib extension. */
export function defaultCollection(name: string): string {
  return name.replace(/\.bib(?:tex)?$/i, '').trim()
}

/** Flat list of headings and entry rows with their pixel offsets and total scroll height. */
export function reviewLines(review: ImportReview): { lines: ReviewLine[]; height: number } {
  const lines: ReviewLine[] = []
  let top = 0
  for (const group of review.groups) {
    if (!group.rows.length) continue
    lines.push({
      kind: 'head',
      id: `head-${group.id}`,
      group: group.id,
      title: groupHeading(group.id, review.again).title,
      count: whole(group.rows.length),
      top,
      height: HEAD_HEIGHT,
    })
    top += HEAD_HEIGHT
    for (const row of group.rows) {
      lines.push({ kind: 'row', id: row.id, group: group.id, row, top, height: ROW_HEIGHT })
      top += ROW_HEIGHT
    }
  }
  if (review.same > 0) {
    lines.push({
      kind: 'head',
      id: 'head-quiet',
      group: 'quiet',
      title: 'No change',
      count: `${many(review.same, 'other item')} ${review.same === 1 ? 'is' : 'are'} the same as last time.`,
      top,
      height: HEAD_HEIGHT,
    })
    top += HEAD_HEIGHT
  }
  return { lines, height: top }
}

/** Index range [start, end) of lines that overlap the visible scroll window, with optional overscan rows. */
export function visibleRange(lines: readonly ReviewLine[], scrollTop: number, viewHeight: number, extra = 6): [number, number] {
  const total = lines.length
  if (!total) return [0, 0]
  let low = 0
  let high = total
  while (low < high) {
    const mid = (low + high) >>> 1
    if (lines[mid].top + lines[mid].height <= scrollTop) low = mid + 1
    else high = mid
  }
  const start = Math.max(0, low - extra)
  const bottom = scrollTop + viewHeight
  low = start
  high = total
  while (low < high) {
    const mid = (low + high) >>> 1
    if (lines[mid].top < bottom) low = mid + 1
    else high = mid
  }
  return [start, Math.min(total, low + extra)]
}
