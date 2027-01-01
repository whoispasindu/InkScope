import type { IconName } from '../iconPaths.ts'
import type { ItemForm, ReferenceKind } from './libraryEngine.ts'

interface KindInfo {
  name: string
  icon: IconName
  /** What the field `place` is called */
  place: string
  /** Fields that such a work does not have */
  without: readonly (keyof ItemForm)[]
}

export const REFERENCE_KINDS: Record<ReferenceKind, KindInfo> = {
  article: { name: 'Journal article', icon: 'article', place: 'Journal', without: [] },
  book: { name: 'Book', icon: 'book', place: 'Publisher', without: ['volume', 'number', 'pages'] },
  incollection: { name: 'Book chapter', icon: 'book', place: 'Book', without: ['volume', 'number'] },
  inproceedings: { name: 'Conference paper', icon: 'article', place: 'Conference', without: [] },
  phdthesis: { name: 'Thesis', icon: 'book', place: 'University', without: ['volume', 'number', 'pages'] },
  techreport: { name: 'Report', icon: 'book', place: 'Institution', without: ['volume', 'pages'] },
  misc: { name: 'Preprint or website', icon: 'book', place: 'Website or archive', without: ['volume', 'number', 'pages'] },
}
