import { useDeferredValue, useMemo } from 'react'
import type { LibraryItem } from '../../shared/library/libraryEngine.ts'
import type { Paper } from '../../shared/manuscript/paperEngine.ts'
import type { PaperText } from '../../shared/manuscript/paperTexts.ts'
import { figureFile, inPaper } from '../paperWords.ts'
import { isLatexFile } from './paperEditor.ts'
import type { Citable, PaperFacts } from './paperFacts.ts'
import { citationsOf, labelsOf, sourcesOf } from './paperIndex.ts'

/** The same object as long as nothing in it changes, so the editor draws less. */
const useSame = <T,>(value: T): T => {
  const words = useMemo(() => JSON.stringify(value), [value])
  return useMemo(() => JSON.parse(words) as T, [words])
}

const NO_ITEMS: readonly LibraryItem[] = []

/** What the editor knows about the whole paper: linked numbers and graphs, labels, sources, and every citation */
export function usePaperFacts(paper: Paper | null, files: readonly PaperText[], items = NO_ITEMS) {
  const calm = useDeferredValue(files) // Typing comes first.
  const latex = useMemo(() => calm.filter(({ name }) => isLatexFile(name)), [calm])
  const books = calm.filter(({ name }) => /\.bib$/i.test(name)).map(({ text }) => text).join('\n')
  const sources = useMemo(() => sourcesOf(books), [books])
  const labels = useSame(useMemo(() => labelsOf(latex), [latex]))
  const citations = useMemo(() => citationsOf(latex), [latex])
  const keys = useSame(useMemo(() => [...new Set(citations.map(({ key }) => key))], [citations]))
  const citable = useSame(useMemo((): Citable[] => {
    const inFiles = new Set(sources.map(({ key }) => key))
    const live = items.filter((item) => !item.trashed)
    const known = new Set(live.map(({ key }) => key))
    return [
      ...live.map(({ key, title, by, id }) => ({ key, title: title || by, item: inFiles.has(key) ? '' : id })),
      ...sources.filter(({ key }) => !known.has(key)).map(({ key, title, author }) => ({ key, title: title || author, item: '' })),
    ]
  }, [items, sources]))
  const cited = useMemo(() => (keys.includes('*') ? sources : sources.filter(({ key }) => keys.includes(key))), [keys, sources])
  const numbers = useSame(Object.fromEntries((paper?.review.numbers ?? []).map((number) => [number.name, { value: number.old && inPaper(number, paper!.review), what: number.what }])))
  const graphs = useSame(Object.fromEntries((paper?.review.figures ?? []).map(({ name, file }) => [figureFile(name), file])))
  const facts = useMemo((): PaperFacts => ({ numbers, graphs, labels, citable, cited, isLatex: true }), [numbers, graphs, labels, citable, cited])
  return { facts, citations }
}
