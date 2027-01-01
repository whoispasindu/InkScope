import { useState, type FormEvent } from 'react'
import { useApp } from '../shared/app.ts'
import { Dialog } from '../shared/controls.tsx'
import type { PaperReview } from '../shared/manuscript/paperEngine.ts'
import { joinWords } from '../shared/text.ts'

/** Someone changed a file that InkScope writes. The author decides, and nothing is lost. */
export function ChangedFilesDialog({ review, onClose }: { review: PaperReview; onClose: () => void }) {
  const { changePaper, say } = useApp()
  const [choice, setChoice] = useState<'ours' | 'theirs'>('ours')
  const names = review.changed_files.map((changed) => `generated/${changed.file}`)
  const lines = review.changed_files.flatMap((changed) => changed.lines)
  const one = names.length === 1
  const go = async (event: FormEvent) => {
    event.preventDefault()
    if (choice === 'theirs') say(`The ${one ? 'file stays as it is' : 'files stay as they are'}. You can decide later.`)
    else {
      const done = await changePaper('use_own_files', {})
      if (done) say(`The paper has the numbers from InkScope again. The changed ${one ? 'file is' : 'files are'} kept as ${joinWords(done.kept)}.`)
    }
    onClose()
  }
  const ways = [
    ['ours', 'Use the numbers from InkScope', `${lines.length === 1 ? `The line becomes ${lines[0].ours} again.` : 'The files become as InkScope wrote them.'} The changed ${one ? 'file is' : 'files are'} kept under another name, so nothing is lost.`],
    ['theirs', `Leave the ${one ? 'file as it is' : 'files as they are'} for now`, `${lines.length === 1 && lines[0].theirs ? `The paper keeps ${lines[0].theirs}. ` : ''}InkScope does not write in the folder until you decide.`],
  ] as const
  return (
    <Dialog title={one ? `${names[0]} was changed` : `${names.length} files were changed`} width={620} onClose={onClose}>
      <p className="dialog-text">{one ? 'Someone changed this file outside InkScope.' : `Someone changed ${joinWords(names)} outside InkScope.`} InkScope writes here, so a change would be lost at the next approval.</p>
      <form className="dialog-form" onSubmit={(event) => void go(event)}>
        <div className="paper-scroll">
          {lines.length > 0 ? (
            <div className="result-box">
              <table className="result-table paper-table">
                <thead><tr><th scope="col">Number</th><th scope="col">InkScope wrote</th><th scope="col">The file says now</th></tr></thead>
                <tbody>{lines.map((line) => <tr key={line.name}><th scope="row"><span className="mono">\{line.name}</span></th><td className="mono">{line.ours}</td><td className="mono paper-waits">{line.theirs || 'not there'}</td></tr>)}</tbody>
              </table>
            </div>
          ) : <p className="hint">No linked number is different, but something else in the {one ? 'file' : 'files'} is.</p>}
          <div className="paper-choices" role="radiogroup" aria-label="What to do">
            {ways.map(([id, title, text]) => (
              <button key={id} type="button" role="radio" aria-checked={choice === id} onClick={() => setChoice(id)}>
                <span className="choice-dot" />
                <span><strong>{title}</strong><small>{text}</small></span>
              </button>
            ))}
          </div>
          <p className="hint">Do you want a number that never changes? Type it in your own text, without a link.</p>
        </div>
        <div className="foot">
          <button type="button" className="box big" onClick={onClose}>Cancel</button>
          <button type="submit" className="main big">Continue</button>
        </div>
      </form>
    </Dialog>
  )
}
