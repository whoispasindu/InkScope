import { useDeferredValue, useMemo } from 'react'
import type { Paper } from '../../shared/manuscript/paperEngine.ts'
import type { PaperText } from '../../shared/manuscript/paperTexts.ts'
import { figureFile, inPaper } from '../paperWords.ts'
import { isLatexFile } from './paperEditor.ts'
import type { PaperFacts } from './paperFacts.ts'
import { citedKeys, labelsOf, sourcesOf } from './paperIndex.ts'

/** The same object as long as nothing in it changes, so the editor draws less. */
const useSame = <T,>(value: T): T => {
  const words = JSON.stringify(value)
  return useMemo(() => JSON.parse(words) as T, [words])
}

/** What the editor knows about the whole paper: linked numbers and graphs, labels and sources */
export function usePaperFacts(paper: Paper | null, files: readonly PaperText[]): PaperFacts {
  const calm = useDeferredValue(files) // Typing comes first.
  const latex = useMemo(() => calm.filter(({ name }) => isLatexFile(name)), [calm])
  const books = calm.filter(({ name }) => /\.bib$/i.test(name)).map(({ text }) => text).join('\n')
  const sources = useMemo(() => sourcesOf(books), [books])
  const labels = useSame(useMemo(() => labelsOf(latex), [latex]))
  const keys = useSame(useMemo(() => [...citedKeys(latex)], [latex]))
  const cited = useMemo(() => (keys.includes('*') ? sources : sources.filter(({ key }) => keys.includes(key))), [keys, sources])
  const numbers = useSame(Object.fromEntries((paper?.review.numbers ?? []).map((number) => [number.name, { value: number.old && inPaper(number, paper!.review), what: number.what }])))
  const graphs = useSame(Object.fromEntries((paper?.review.figures ?? []).map(({ name, file }) => [figureFile(name), file])))
  return useMemo(() => ({ numbers, graphs, labels, sources, cited, isLatex: true }), [numbers, graphs, labels, sources, cited])
}
