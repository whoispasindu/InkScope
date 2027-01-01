import { useEffect, useMemo } from 'react'
import { askApp, type Project } from '../engine.ts'
import { askPaper, compilePaper } from './paperEngine.ts'
import { PaperPdf } from './paperPdf.ts'
import { PaperTexts } from './paperTexts.ts'

/** The texts and the PDF of the paper. They live as long as the project is open, also on other pages. */
export interface Writing {
  texts: PaperTexts
  pdf: PaperPdf
}

/** Opens the paper of the project for the editor, and reads the files again when the user comes back from another program. */
export function useWriting(project: Project | null): Writing | null {
  const id = project?.paper.linked ? project.id : ''
  const writing = useMemo(() => {
    if (!id) return null
    const texts = new PaperTexts(askPaper)
    const save = async () => {
      await texts.save()
      await texts.read()
    }
    return { texts, pdf: new PaperPdf({ compile: compilePaper, last: () => askApp('lastPaperPdf'), save }) }
  }, [id])
  const change = project?.paper
  useEffect(() => {
    if (!writing) return
    const read = async () => {
      const wasOpen = writing.texts.now().ready
      if ((await writing.texts.read()) && wasOpen) writing.pdf.soon()
    }
    void read() // Also after an approval, because then the numbers in the paper are new.
    window.addEventListener('focus', read)
    return () => window.removeEventListener('focus', read)
  }, [writing, change])
  useEffect(() => {
    void writing?.pdf.open().catch(() => {}) // Without the last PDF, the first compile makes one.
    return () => writing?.pdf.close()
  }, [writing])
  return writing
}
