import { useDeferredValue, useMemo, useState } from 'react'
import { useApp } from '../../shared/app.ts'
import { askApp } from '../../shared/engine.ts'
import type { Paper } from '../../shared/manuscript/paperEngine.ts'
import type { Writing } from '../../shared/manuscript/useWriting.ts'
import { many } from '../../shared/text.ts'
import { useStore } from '../../shared/useStore.ts'
import { clock } from '../paperWords.ts'
import { paperProblems } from './latexProblems.ts'
import { openWriting } from './openWriting.ts'
import { outlineOf } from './paperIndex.ts'
import { usePaperFacts } from './usePaperFacts.ts'

export type WriteDialog = { kind: 'compare' | 'log' | 'old' | 'new' } | { kind: 'package'; name: string } | null

/** The open paper, as the view “Write” and the page around it need it */
export function useWrite(writing: Writing | null, paper: Paper | null) {
  const { say, attempt, library } = useApp()
  const open = writing && openWriting(writing)
  const texts = useStore(writing?.texts ?? null)
  const pdf = useStore(writing?.pdf ?? null)
  const now = useStore(open?.editor ?? null)
  const layout = useStore(open?.layout ?? null)
  const [dialog, setDialog] = useState<WriteDialog>(null)
  const files = useMemo(() => texts?.files ?? [], [texts?.files])
  const main = texts?.main ?? ''
  const { facts, citations } = usePaperFacts(paper, files, library?.items)
  const calm = useDeferredValue(files)
  const outline = useMemo(() => outlineOf(calm, main, Object.fromEntries(Object.entries(facts.numbers).map(([name, { value }]) => [name, value]))), [calm, main, facts.numbers])
  const made = pdf?.failed ? pdf.made : null
  // The mistakes belong to the text that LaTeX read, so they stay while the user types.
  const problems = useMemo(() => (made && writing ? paperProblems(made, [...writing.texts.now().files], main, Object.keys(facts.numbers)) : []), [made, writing, main, facts.numbers])
  if (!writing || !open || !texts || !pdf || !now || !layout) return null

  const savePdf = async () => {
    setDialog(null)
    const saved = await attempt(() => askApp('savePaperPdf'))
    if (saved) say(`The PDF is saved as ${saved}.`)
  }
  const wrong = problems.find((problem) => problem.place)
  return {
    ...open, writing, texts, files, main, pdf, now, layout, show: open.layout, facts, citations, outline, problems, dialog, setDialog, savePdf,
    /** The open file */
    file: files.find((one) => one.name === now.file),
    /** The file with the first mistake, or empty */
    wrongFile: wrong?.place?.file ?? '',
    /** Asks first if the PDF is older than the text. */
    askSavePdf: () => (pdf.failed ? setDialog({ kind: 'old' }) : void savePdf()),
    find: () => {
      if (layout.show === 'pdf') open.layout.change({ show: 'both' })
      open.editor.openFind()
    },
    /** For the line at the bottom */
    status: `${now.kind === 'visual' ? 'Visual Editor, ' : ''}${now.file}, line ${now.line}${problems.length ? `, ${many(problems.length, 'problem')}` : pdf.at ? `, PDF from ${clock(pdf.at)}` : ''}`,
    /** The first file that could not be saved, or empty */
    unsaved: files.find((one) => one.other || one.problem)?.name ?? '',
  }
}

export type Write = NonNullable<ReturnType<typeof useWrite>>
