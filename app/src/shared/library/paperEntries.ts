import type { PaperTexts } from '../manuscript/paperTexts.ts'
import { askLibrary } from './libraryEngine.ts'

/** The engine reads the files of the paper, so what was typed must be saved before it is asked. */
export async function saveTextsFirst(texts: PaperTexts) {
  if (!(await texts.save())) throw new Error('A text of your paper is not saved yet. Open the Manuscript tab and choose first which text to keep.')
}

/** Puts the entries of these items into the .bib file of the paper. Answers true if the file changed. */
export async function addEntries(texts: PaperTexts, items: string[]): Promise<boolean> {
  await saveTextsFirst(texts)
  const { wrote } = await askLibrary('add_entries', { items })
  if (wrote.length) await texts.read()
  return wrote.length > 0
}
