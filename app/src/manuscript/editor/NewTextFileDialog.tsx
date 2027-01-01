import { useState, type FormEvent } from 'react'
import { Dialog } from '../../shared/controls.tsx'

const BAD_CHARACTERS = /[^\p{L}\p{N} _./-]/u

function fileWithEnding(clean: string): string {
  const last = clean.split('/').at(-1) ?? ''
  return clean && last && !last.includes('.') ? `${clean}.tex` : clean
}

function fileProblem(file: string, names: readonly string[]): string {
  if (!file) return ''
  if (BAD_CHARACTERS.test(file)) return 'Use only letters, digits, spaces, hyphens, underscores, dots and slashes.'
  const lower = file.toLowerCase()
  if (names.some((other) => other.toLowerCase() === lower)) return `There is already a file “${file}”.`
  return ''
}

/** Asks for the name of a new text file in the paper. The engine checks the name again. */
export function NewTextFileDialog({ names, onAdd, onClose }: { names: string[]; onAdd: (name: string) => void; onClose: () => void }) {
  const [typed, setTyped] = useState('')
  const clean = typed.trim()
  const file = fileWithEnding(clean)
  const warning = fileProblem(file, names)
  const shown = file.replace(/\.tex$/i, '') || 'sections/discussion'
  const add = (event: FormEvent) => {
    event.preventDefault()
    if (!clean || warning) return
    onAdd(file)
  }
  return (
    <Dialog title="New text file" width={460} onClose={onClose}>
      <form className="dialog-form" onSubmit={add}>
        <div className="paper-scroll">
          <label className="field">
            Name
            <input className="mono" value={typed} placeholder="sections/discussion.tex" spellCheck={false} onChange={(event) => setTyped(event.target.value)} />
          </label>
          {warning && <p className="warning" role="alert">{warning}</p>}
          <p className="hint">To show its text in the paper, write <span className="mono">\input{'{'}{shown}{'}'}</span> where it belongs.</p>
        </div>
        <div className="foot">
          <button type="button" className="box big" onClick={onClose}>Cancel</button>
          <button type="submit" className="main big" disabled={!clean || Boolean(warning)}>Make the file</button>
        </div>
      </form>
    </Dialog>
  )
}
