import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useApp } from '../shared/app.ts'
import { Dialog } from '../shared/controls.tsx'
import { askApp, EngineProblem, openLockedCopy, type FoundCopy, type Project } from '../shared/engine.ts'
import { LockedFile } from '../shared/locked/LockedFile.tsx'
import { MOST_LETTERS } from '../shared/locked/password.ts'
import { day, fileSize } from '../shared/text.ts'

interface OpenCopyDialogProps {
  found: FoundCopy
  /** Shows the window for another file. */
  onOther: () => void
  onOpened: (project: Project) => void
  onClose: () => void
}

/** Asks for the password of a locked copy, and makes a normal project folder from it. */
export function OpenCopyDialog({ found, onOther, onOpened, onClose }: OpenCopyDialogProps) {
  const { attempt, say } = useApp()
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [parent, setParent] = useState(0)
  const [place, setPlace] = useState('')
  /** How often the password was wrong, and if the last one still is in the field */
  const [wrong, setWrong] = useState({ times: 0, now: false })
  const [damaged, setDamaged] = useState(false)
  const [done, setDone] = useState<number | null>(null)
  const stop = useRef<AbortController>(null)
  const field = useRef<HTMLInputElement>(null)
  const problemId = useId()
  const busy = done !== null

  useEffect(() => {
    let old = false
    void attempt(() => askApp('lockedCopyPlace', found.id, parent)).then((path) => !old && path && setPlace(path))
    return () => {
      old = true
    }
  }, [attempt, found.id, parent])
  useEffect(() => () => stop.current?.abort(), [])

  const changeParent = async () => {
    const chosen = await attempt(() => askApp('chooseParent'))
    if (chosen) setParent(chosen.id)
  }
  const openIt = async (event: FormEvent) => {
    event.preventDefault()
    if (!password || busy) return
    setDone(0)
    const job = new AbortController()
    stop.current = job
    try {
      onOpened(await openLockedCopy({ file: found.id, password, parent }, { signal: job.signal, onProgress: (state) => setDone(state.done) }))
    } catch (error) {
      setDone(null)
      const problem = error instanceof EngineProblem ? error : null
      if (problem?.reason === 'password') {
        setWrong((before) => ({ times: before.times + 1, now: true }))
        requestAnimationFrame(() => field.current?.select())
      } else if (problem?.reason === 'damaged') setDamaged(true)
      else if (!problem?.cancelled) say(error instanceof Error ? error.message : String(error))
    }
  }

  const file = <LockedFile name={found.name} text={`${fileSize(found.size)}, in ${found.place}, ${day(found.changed)}`} />
  if (damaged) {
    return (
      <Dialog key="damaged" title="This locked copy is damaged" width={500} onClose={onClose}>
        {file}
        <div className="locked-damaged" role="alert">
          <p>The password is right, but the file changed after it was made, or its end is missing. InkScope opened nothing, so no damaged numbers can come into your work.</p>
          <p><strong>What you can do</strong></p>
          <ul>
            <li>Copy or download the file again. Maybe the first try stopped too early.</li>
            <li>Use another copy, for example from your backup.</li>
            <li>Ask the person who sent it to make a new one.</li>
          </ul>
        </div>
        <div className="foot">
          <button className="box" onClick={onOther}>Choose another file…</button>
          <button className="main" onClick={onClose}>Close</button>
        </div>
      </Dialog>
    )
  }
  const problem = !wrong.now ? '' : wrong.times > 1 ? 'Still not the right password. If you are sure about it, this file may be damaged. Then try another copy of it.' : 'This password does not open the file. Look at capital letters and at the language of your keyboard.'
  return (
    <Dialog title="Open a locked copy" width={500} onClose={busy ? undefined : onClose}>
      {file}
      <form className="dialog-form" onSubmit={(event) => void openIt(event)}>
        <label className="field">
          Password
          <span className="locked-password">
            <input ref={field} className="tall" type={shown ? 'text' : 'password'} value={password} maxLength={MOST_LETTERS} readOnly={busy} autoComplete="off" spellCheck={false} aria-invalid={Boolean(problem)} aria-describedby={problemId} onChange={(event) => {
              setPassword(event.target.value)
              setWrong({ ...wrong, now: false })
            }} />
            <button type="button" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button>
          </span>
        </label>
        <p id={problemId} role="alert" className="locked-problem">{problem}</p>
        <div className="field">
          Put the project in
          <div className="start-folder-row">
            <span className="start-folder-path cut" title={place}>{place || '…'}</span>
            <button type="button" className="box start-input-tall" disabled={busy} onClick={() => void changeParent()}>Change</button>
          </div>
        </div>
        <p className="hint">The project becomes a normal folder that is not locked. The locked copy stays as it is.</p>
        <div className="foot">
          <button type="button" className="box" onClick={busy ? () => stop.current?.abort() : onClose}>{busy ? 'Stop' : 'Cancel'}</button>
          <button type="submit" className="main" disabled={!password || busy}>{busy ? `Opening… ${Math.round(done * 100)}%` : 'Open'}</button>
        </div>
      </form>
    </Dialog>
  )
}
