import { useState, type FormEvent } from 'react'
import { Dialog } from '../../shared/controls.tsx'
import { day } from '../../shared/text.ts'
import { clock } from '../paperWords.ts'
import { ChoiceList, type ChoiceOption } from '../../shared/ChoiceList.tsx'
import { DifferenceTable } from './DifferenceTable.tsx'
import type { LineDifference } from './textDifferences.ts'

const CHOICES: readonly ChoiceOption<'mine' | 'other'>[] = [
  { id: 'mine', title: 'Keep the text from InkScope', text: 'The other text is kept as a copy in this project.' },
  { id: 'other', title: 'Keep the text from the other program', text: 'Your text from InkScope is kept as a copy in this project.' },
]

interface CompareTextDialogProps {
  file: string
  changed: string
  differences: LineDifference[]
  more: number
  onKeep: (which: 'mine' | 'other') => void
  onClose: () => void
}

/** A file was changed both here and in another program. The author decides which text to keep. */
export function CompareTextDialog({ file, changed, differences, more, onKeep, onClose }: CompareTextDialogProps) {
  const [choice, setChoice] = useState<'mine' | 'other'>('mine')
  const keep = (event: FormEvent) => {
    event.preventDefault()
    onKeep(choice)
  }
  return (
    <Dialog title="Which text do you want to keep?" width={760} onClose={onClose}>
      <p className="dialog-text paper-break">
        <span className="mono">{file}</span> was changed in another program {day(changed).toLowerCase()} at {clock(new Date(changed))}. You also changed it here.
      </p>
      <form className="dialog-form" onSubmit={keep}>
        <div className="paper-scroll">
          <DifferenceTable differences={differences} more={more} first="Here in InkScope" second="In the other program" />
          <ChoiceList label="What to keep" value={choice} options={CHOICES} onChange={setChoice} />
          <p className="hint">If only the other program changed a file, InkScope shows the new text by itself and does not ask.</p>
        </div>
        <div className="foot">
          <button type="button" className="box big" onClick={onClose}>Cancel</button>
          <button type="submit" className="main big">Keep this text</button>
        </div>
      </form>
    </Dialog>
  )
}
