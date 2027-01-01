import { useState, type FormEvent } from 'react'
import { Dialog } from '../../shared/controls.tsx'
import { day, many } from '../../shared/text.ts'
import { clock } from '../paperWords.ts'
import { ChoiceList, type ChoiceOption } from '../../shared/ChoiceList.tsx'
import './editorWindows.css'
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
          <div className="result-box editor-compare-box">
            <table className="result-table editor-compare">
              <thead>
                <tr>
                  <th scope="col" className="editor-line">Line</th>
                  <th scope="col">Here in InkScope</th>
                  <th scope="col">In the other program</th>
                </tr>
              </thead>
              <tbody>
                {differences.map(({ line, mine, other }, index) => (
                  <tr key={index}>
                    <th scope="row" className="editor-line">{line}</th>
                    <LineCell text={mine} />
                    <LineCell text={other} />
                  </tr>
                ))}
                {more > 0 && (
                  <tr className="editor-more">
                    <td colSpan={3}>and {many(more, 'more line')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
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

function LineCell({ text }: { text: string | null }) {
  return <td className={`${text === null ? 'editor-missing' : 'mono'} editor-diff`}>{text ?? '(this line is not here)'}</td>
}
