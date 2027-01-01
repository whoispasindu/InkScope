import type { ReactNode } from 'react'
import { Icon } from '../../shared/Icon.tsx'
import type { IconName } from '../../shared/iconPaths.ts'
import { many } from '../../shared/text.ts'
import { CHECKS, type CheckName, type Finding } from './submissionEngine.ts'
import { CHECK_WORDS, decisionOf, findingWords, type Repair, type ShownLine } from './submissionWords.ts'
import type { OpenSubmission } from './useSubmission.ts'

interface Row {
  icon: IconName
  color: 'good' | 'bad' | 'asks' | 'waits'
  /** For a screen reader, because the sign says it only with its form and color */
  state: string
  text: ReactNode
}

/** The six checks, each with what it found */
export function CheckList({ submission }: { submission: OpenSubmission }) {
  const { findings, stage, repair } = submission
  return (
    <ol className="submit-box submit-checks" aria-label="Checks" aria-busy={stage === 'busy'}>
      {CHECKS.map((name) => {
        const mine = stage === 'busy' ? [] : findings.filter((one) => one.check === name)
        const { icon, color, state, text } = rowOf(name, mine, submission)
        return (
          <li key={name}>
            <div className="submit-check">
              <span className={`submit-${color}`} role="img" aria-label={state} title={state}><Icon name={icon} size={19} /></span>
              <div><strong>{CHECK_WORDS[name].title}</strong><br /><span>{text}</span></div>
            </div>
            {mine.map((finding, number) => <FindingBox key={number} finding={finding} onRepair={repair} />)}
          </li>
        )
      })}
    </ol>
  )
}

function rowOf(name: CheckName, mine: Finding[], { stage, step, findings, about, decide }: OpenSubmission): Row {
  const { looks, fine } = CHECK_WORDS[name]
  const waits = (text: string, state = 'Not checked yet', icon: IconName = 'clock'): Row => ({ icon, color: 'waits', state, text })
  if (stage === 'new') return waits(looks, undefined, 'circle')
  if (stage === 'busy') {
    const [now, place] = [CHECKS.indexOf(step || 'files'), CHECKS.indexOf(name)]
    if (place < now) return { icon: 'okay', color: 'good', state: 'Checked', text: looks }
    return place === now ? waits('Checking…', 'Checking') : waits(looks)
  }
  if (mine.length) {
    const problems = mine.filter((one) => !one.ask).length
    if (problems) return { icon: 'cross', color: 'bad', state: 'Problem', text: `${many(problems, 'problem')} to repair.` }
    const package_ = mine.some((one) => one.kind === 'mistake' && one.package)
    return { icon: 'help', color: 'asks', state: 'Question', text: package_ ? 'The paper needs a LaTeX package that is not on this computer.' : stage === 'raw' ? 'InkScope could not make the PDF here.' : 'Please decide.' }
  }
  if (name === 'build' && stage !== 'ready' && stage !== 'old') return waits(findings.length ? 'This starts when the points above are done.' : 'This starts when you press “Check again”.')
  const decision = decisionOf(name, about!.answers)
  const pages = name === 'build' && about?.ready?.pages
  const text = decision ? <>{decision.text} <button className="submit-back" onClick={() => decide(decision.back)}>Change this</button></> : pages ? `${fine} ${many(pages, 'page')}, no errors.` : fine
  return { icon: 'okay', color: 'good', state: 'Fine', text }
}

/** One finding: where it is, the words in the paper, and what helps */
function FindingBox({ finding, onRepair }: { finding: Finding; onRepair: (repair: Repair) => void }) {
  const { title, at, place, lines, pairs, text, buttons } = findingWords(finding)
  return (
    <section className="submit-finding" aria-label={title}>
      <header>
        <strong>{title}</strong>
        {place && <button title="Show it in the text" onClick={() => onRepair({ do: 'open', place })}>{at}</button>}
      </header>
      <div>
        {lines.length > 0 && <div className="submit-lines mono">{lines.map((line, number) => <PaperLine key={number} {...line} onOpen={(to) => onRepair({ do: 'open', place: to })} named={lines.length > 1} />)}</div>}
        {pairs.length > 0 && (
          <dl className="submit-pairs">
            {pairs.map(({ name, old, now }, number) => <div key={number}><dt>{name}</dt><dd><del>{old}</del> <ins>{now}</ins></dd></div>)}
          </dl>
        )}
        <p className="hint">{text}</p>
        {buttons.length > 0 && <div className="submit-buttons">{buttons.map((button, number) => <button key={button.text} className={number ? 'box' : 'main'} onClick={() => onRepair(button.repair)}>{button.text}</button>)}</div>}
      </div>
    </section>
  )
}

function PaperLine({ place, before, part, after, bad, named, onOpen }: ShownLine & { named: boolean; onOpen: (place: NonNullable<ShownLine['place']>) => void }) {
  return (
    <div>
      {named && place && <button title="Show it in the text" onClick={() => onOpen(place)}>{place.file}, line {place.line}</button>}
      {before}{part && <mark className={bad ? 'bad' : undefined}>{part}</mark>}{after}
    </div>
  )
}
