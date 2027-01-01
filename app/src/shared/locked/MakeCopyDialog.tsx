import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useApp } from '../app.ts'
import { ChoiceList } from '../ChoiceList.tsx'
import { Dialog, ProgressBar } from '../controls.tsx'
import { askApp, makeLockedCopy, type CopyProgress, type CopyWay, type LockedCopy } from '../engine.ts'
import { Icon } from '../Icon.tsx'
import { saveTextsFirst } from '../library/paperEntries.ts'
import { fileSize, many } from '../text.ts'
import { LockedFile } from './LockedFile.tsx'
import { countLetters, FEWEST_LETTERS, makePassword, MOST_LETTERS } from './password.ts'

const STEPS = [
  { step: 'pack', text: 'Put the project in one file' },
  { step: 'lock', text: 'Lock it with your password' },
  { step: 'check', text: 'Open it once to check every part' },
] as const

/** Makes one file with the whole project, closed with a password. */
export function MakeCopyDialog({ onClose }: { onClose: () => void }) {
  const { attempt, writing } = useApp()
  const [sizes, setSizes] = useState<Record<CopyWay, number> | null>(null)
  const [way, setWay] = useState<CopyWay>('all')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [shown, setShown] = useState(false)
  const [kept, setKept] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [progress, setProgress] = useState<CopyProgress | null>(null)
  const [copy, setCopy] = useState<LockedCopy | null>(null)
  const stop = useRef<AbortController>(null)

  useEffect(() => {
    let closed = false
    void attempt(async () => {
      if (writing) await saveTextsFirst(writing.texts)
      return askApp('lockedCopySizes')
    }).then((found) => !closed && found && setSizes(found))
    return () => {
      closed = true
      stop.current?.abort()
    }
  }, [attempt, writing])

  const letters = countLetters(password)
  const isLong = letters >= FEWEST_LETTERS
  const differs = again !== '' && !(isLong ? again === password : password.startsWith(again))
  const ready = isLong && again === password && kept && !choosing
  const help = differs ? 'The two passwords are different.' : isLong ? 'Long enough.' : letters ? `${many(FEWEST_LETTERS - letters, 'more letter')} needed.` : `Use ${FEWEST_LETTERS} letters or more. Four words that do not belong together are good.`

  const make = async (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return
    setChoosing(true)
    const job = new AbortController()
    stop.current = job
    const made = await attempt(async () => {
      if (writing) await saveTextsFirst(writing.texts)
      return makeLockedCopy({ way, password }, { signal: job.signal, onProgress: setProgress })
    })
    setChoosing(false)
    setProgress(null)
    if (job.signal.aborted) return onClose()
    if (made) setCopy(made)
  }
  const makeOne = () => {
    const made = makePassword()
    setPassword(made)
    setAgain(made)
    setShown(true)
    setKept(false)
  }
  const sizeOf = (which: CopyWay) => (sizes ? ` ${fileSize(sizes[which])}.` : '')

  if (copy) {
    return (
      <Dialog key="done" title="The locked copy is ready" width={560} onClose={onClose}>
        <p className="dialog-text">You can store it or send it. Send the password in another way.</p>
        <LockedFile name={copy.name} text={`${fileSize(copy.size)}, in ${copy.folder}`} />
        <p className="locked-okay"><Icon name="okay" /><span>InkScope opened the file once with your password, and every part is fine.</span></p>
        <p className="hint">To open it, choose “Open a locked copy” on the Start page. The file has the open format age, so other programs can open it too.</p>
        <div className="foot">
          <button className="box" onClick={() => void attempt(() => askApp('showLockedCopy'))}>Show in the folder</button>
          <button className="main" onClick={onClose}>Close</button>
        </div>
      </Dialog>
    )
  }
  if (progress) {
    const at = STEPS.findIndex(({ step }) => step === progress.step)
    return (
      <Dialog key="work" title="Making the locked copy…" width={560}>
        <p className="dialog-text">You can keep this window open or stop. If you stop, no half file stays behind.</p>
        <ol className="locked-steps">
          {STEPS.map(({ step, text }, index) => (
            <li key={step} aria-current={index === at ? 'step' : undefined} className={index < at ? 'done' : undefined}>
              <Icon name={index < at ? 'okay' : index === at ? 'clock' : 'circle'} />{text}
            </li>
          ))}
        </ol>
        <p className="only-heard" role="status">{STEPS[at].text}</p>
        <ProgressBar label="Making the locked copy" done={(at + progress.done) / STEPS.length} />
        <div className="foot"><button className="box" onClick={() => stop.current?.abort()}>Stop</button></div>
      </Dialog>
    )
  }
  return (
    <Dialog title="Make a locked copy" width={560} onClose={choosing ? undefined : onClose}>
      <p className="dialog-text">One file with the whole project, closed with a password. Your project stays open and does not change.</p>
      <form className="dialog-form" onSubmit={(event) => void make(event)}>
        <div className="locked-scroll">
          <ChoiceList label="What goes in the copy" value={way} onChange={setWay} options={[
            { id: 'all', title: 'Everything, to store it', text: `Data, graphs, reports, paper, library and the whole history.${sizeOf('all')}` },
            { id: 'share', title: 'To share it with another person', text: `Without your private notes and without the history of old changes.${sizeOf('share')}` },
          ]} />
          <div className="locked-pair">
            <label className="field">
              Password
              <input className="tall" type={shown ? 'text' : 'password'} value={password} maxLength={MOST_LETTERS} autoComplete="new-password" spellCheck={false} aria-describedby="locked-help" onChange={(event) => {
                setPassword(event.target.value)
                setKept(false)
              }} />
            </label>
            <label className="field">
              The same password again
              <input className="tall" type={shown ? 'text' : 'password'} value={again} maxLength={MOST_LETTERS} autoComplete="new-password" spellCheck={false} aria-invalid={differs} aria-describedby="locked-help" onChange={(event) => setAgain(event.target.value)} />
            </label>
          </div>
          <div className="locked-help">
            <span id="locked-help" role="status" className={differs ? 'text-bad' : isLong ? 'text-good' : undefined}>{help}</span>
            <button type="button" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button>
            <button type="button" onClick={makeOne}>Make one for me</button>
          </div>
          <div className="locked-warning">
            <strong>If you lose this password, nobody can open the copy.</strong> InkScope cannot bring it back. Keep the password in another place than the file, and never send both together.
            <label><button type="button" className="tick" role="checkbox" aria-checked={kept} onClick={() => setKept(!kept)}><Icon name="tick" size={13} /></button>I have saved the password</label>
          </div>
        </div>
        <div className="foot">
          <button type="button" className="box" disabled={choosing} onClick={onClose}>Cancel</button>
          <button type="submit" className="main" disabled={!ready}>Choose where to save…</button>
        </div>
      </form>
    </Dialog>
  )
}
