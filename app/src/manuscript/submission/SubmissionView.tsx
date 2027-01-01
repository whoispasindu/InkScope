import type { IconName } from '../../shared/iconPaths.ts'
import { Icon } from '../../shared/Icon.tsx'
import { useApp } from '../../shared/app.ts'
import { CheckedZip, EarlierChecks } from './CheckedZip.tsx'
import { CheckList } from './CheckList.tsx'
import type { SubmissionStage } from './paperSubmission.ts'
import './submission.css'
import { changeWords, problemsAndQuestions, whenWords } from './submissionWords.ts'
import type { OpenSubmission } from './useSubmission.ts'

interface Head {
  icon?: IconName
  color?: 'good' | 'bad' | 'asks'
  title: string
  text: string
  buttons: { text: string; icon: IconName; main?: boolean; off?: boolean; run: () => void }[]
}

/** Checks the ZIP that a journal would get, and saves exactly the ZIP that was checked. */
export function SubmissionView({ submission }: { submission: OpenSubmission }) {
  const { showPaper } = useApp()
  const { about, problem, stage, findings, showChange } = submission
  if (!about) return <p className="report-note" role="status">{problem || 'Reading the paper…'}</p>
  const { icon, color, title, text, buttons } = headOf(submission, findings.filter((one) => !one.ask).length, findings.filter((one) => one.ask).length)
  const changed = stage === 'old' ? about.ready!.changed! : null
  return (
    <div className="submit">
      {problem && <div className="submit-note" role="alert"><Icon name="warn" size={17} /><span>{problem}</span></div>}
      {changed && (
        <div className="submit-note" role="status">
          <Icon name="warn" size={17} />
          <span><strong>The paper changed after this check.</strong> {changeWords(changed, about)}</span>
          {changed.is_text && <button className="box" onClick={() => void showChange(changed.file)}>Show the change</button>}
          {!changed.file && <button className="box" onClick={() => showPaper('review')}>Review changes</button>}
        </div>
      )}
      <header className="submit-head">
        <div role="status">
          <h2>{icon && <span className={`submit-${color}`}><Icon name={icon} size={22} /></span>}{title}</h2>
          <p>{text}</p>
        </div>
        <div>{buttons.map((button) => <button key={button.text} className={button.main ? 'main big' : 'box big'} disabled={button.off} onClick={button.run}><Icon name={button.icon} size={16} />{button.text}</button>)}</div>
      </header>
      <CheckList submission={submission} />
      {(stage === 'ready' || stage === 'old') && <CheckedZip ready={about.ready!} isOld={stage === 'old'} />}
      {(stage === 'ready' || stage === 'old' || stage === 'new') && <EarlierChecks checks={about.checks.filter((one) => one.at !== about.ready?.at)} />}
    </div>
  )
}

function headOf({ about, stop, check, save, showPdf, setDialog, stage }: OpenSubmission, problems: number, questions: number): Head {
  const again = { text: 'Check again', icon: 'again', main: true, run: () => void check() } as const
  const saveIt = { text: 'Save the ZIP…', icon: 'save', run: () => void save(true) } as const
  const heads: Record<SubmissionStage, () => Head> = {
    new: () => ({
      title: 'Check the paper before you send it', text: 'InkScope makes the ZIP that a journal would get and looks for these problems. Nothing leaves your computer.',
      buttons: [{ text: 'Check the paper', icon: 'okay', main: true, run: () => void check() }],
    }),
    busy: () => ({ title: 'Checking the paper…', text: 'InkScope makes the ZIP first and then checks that ZIP, not your folder.', buttons: [{ text: 'Stop', icon: 'cross', run: stop }] }),
    found: () => ({
      icon: problems ? 'cross' : 'help', color: problems ? 'bad' : 'asks', title: `Not ready: ${problemsAndQuestions(problems, questions)}`,
      text: `InkScope checked the ZIP that a journal would get, not your folder. You cannot save it before ${problems ? 'the problems are repaired' : questions === 1 ? 'you answer the question' : 'you answer the questions'}.`, buttons: [{ ...saveIt, off: true }, again],
    }),
    repaired: () => ({ icon: 'okay', color: 'good', title: 'All problems are repaired', text: 'Now check the new ZIP. InkScope also compiles it in an empty folder.', buttons: [{ ...saveIt, off: true }, again] }),
    raw: () => ({
      icon: 'help', color: 'asks', title: 'Not compiled yet', text: 'The files are fine. But InkScope could not make a PDF from the ZIP.',
      buttons: [{ text: 'Save it anyway…', icon: 'save', run: () => setDialog({ kind: 'raw' }) }, again],
    }),
    ready: () => ({
      icon: 'okay', color: 'good', title: 'The ZIP is ready', text: 'It made the PDF by itself in an empty folder, without internet.',
      buttons: [{ text: 'See its PDF', icon: 'eye', run: () => void showPdf() }, { ...saveIt, main: true }],
    }),
    old: () => ({
      icon: 'clock', color: 'asks', title: `This ZIP was ready ${whenWords(about!.ready!.at)}`, text: 'It does not have your newest text. Check again to get a new ZIP.',
      buttons: [{ ...saveIt, text: 'Save the old ZIP…' }, again],
    }),
  }
  return heads[stage]()
}
