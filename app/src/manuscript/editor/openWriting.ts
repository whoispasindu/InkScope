import type { Writing } from '../../shared/manuscript/useWriting.ts'
import { Store } from '../../shared/store.ts'
import { PaperSubmission } from '../submission/paperSubmission.ts'
import { askSubmission, checkSubmission } from '../submission/submissionEngine.ts'
import { PaperEditor } from './paperEditor.ts'

/** Which halves are shown, and the width of the text in percent */
export class WriteLayout extends Store<{ show: 'both' | 'text' | 'pdf'; part: number }> {
  constructor() {
    super({ show: 'both', part: 50 })
  }
  change = (changes: Partial<ReturnType<WriteLayout['now']>>) => this.set(changes)
}

const open = new WeakMap<Writing, { editor: PaperEditor; layout: WriteLayout; submission: PaperSubmission }>()

/** The editor of this paper, and its check before a submission. They stay as they are while the user looks at another page. */
export function openWriting(writing: Writing) {
  const now = open.get(writing) ?? { editor: new PaperEditor(writing.texts, writing.pdf), layout: new WriteLayout(), submission: new PaperSubmission(writing.texts, { ask: askSubmission, check: checkSubmission }) }
  open.set(writing, now)
  return now
}
