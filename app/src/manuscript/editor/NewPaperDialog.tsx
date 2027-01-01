import { useState, type FormEvent } from 'react'
import { Dialog } from '../../shared/controls.tsx'
import type { PaperLayout } from '../../shared/manuscript/paperEngine.ts'
import { ChoiceList, type ChoiceOption } from '../../shared/ChoiceList.tsx'

const LAYOUTS: readonly ChoiceOption<PaperLayout>[] = [
  { id: 'two', title: 'Two columns', text: 'Looks like a page of a journal.' },
  { id: 'one', title: 'One column', text: 'For a report, a thesis chapter, or a first draft.' },
  { id: 'empty', title: 'Almost empty', text: 'Only the lines that LaTeX needs.' },
]

/** Asks for a title and layout before InkScope makes a new paper in this project. */
export function NewPaperDialog({ title, onStart, onClose }: { title: string; onStart: (title: string, layout: PaperLayout) => void; onClose: () => void }) {
  const [paperTitle, setPaperTitle] = useState(title)
  const [layout, setLayout] = useState<PaperLayout>('two')
  const clean = paperTitle.trim()
  const start = (event: FormEvent) => {
    event.preventDefault()
    if (!clean) return
    onStart(clean, layout)
  }
  return (
    <Dialog title="Start a new paper" width={540} onClose={onClose}>
      <form className="dialog-form" onSubmit={start}>
        <div className="paper-scroll">
          <label className="field">
            Title
            <input value={paperTitle} maxLength={200} onChange={(event) => setPaperTitle(event.target.value)} />
          </label>
          <ChoiceList label="Layout" value={layout} options={LAYOUTS} onChange={setLayout} />
          <p className="hint">The paper is saved in this project, in the folder <span className="mono">paper</span>. It loads your linked numbers from the start. You can open the same files in any other LaTeX editor.</p>
          <p className="hint">Does your journal have its own template? Put it in a folder and use “Choose a folder”.</p>
        </div>
        <div className="foot">
          <button type="button" className="box big" onClick={onClose}>Cancel</button>
          <button type="submit" className="main big" disabled={!clean}>Start writing</button>
        </div>
      </form>
    </Dialog>
  )
}
