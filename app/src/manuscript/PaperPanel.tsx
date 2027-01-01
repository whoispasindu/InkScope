import { useState } from 'react'
import { useApp } from '../shared/app.ts'
import { Fold, Select, TextField } from '../shared/controls.tsx'
import type { Project } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import type { Paper, PaperNumber, Place } from '../shared/manuscript/paperEngine.ts'
import { many } from '../shared/text.ts'
import { useCopyText } from '../shared/useCopyText.ts'
import { commandOf, nameProblem } from './paperWords.ts'
import type { PickedChanges } from './reviewState.ts'

const LONGEST_NAME = 40

/** The settings of the chosen number */
export function NumberPanel({ project, paper, number }: { project: Project; paper: Paper; number: PaperNumber }) {
  const { changePaper, say, showAnalysis } = useApp()
  const copyText = useCopyText()
  const [bad, setBad] = useState('')
  const report = project.analyses.find((item) => item.id === number.report)
  const rename = (typed: string) => {
    const name = typed.trim()
    const problem = name === number.name ? '' : nameProblem(name, paper.review, number)
    setBad(problem)
    if (!problem) void changePaper('change_number_link', { link: number.id, name })
  }
  const setDecimals = async (text: string) => {
    if (await changePaper('change_number_link', { link: number.id, decimals: Number(text) })) say('This waits under Review changes, like every change.')
  }
  const remove = async () => {
    if (number.places) return say(`\\${number.name} is still in ${many(number.places, 'place')}. Take it out of your text first, or the paper will not compile.`)
    if (await changePaper('remove_link', { link: number.id })) say('Link removed. The report stays as it is.')
  }
  return (
    <aside className="panel" aria-label="Settings">
      <h2>Selected number</h2>
      <div className="paper-settings">
        <Fold title="Name">
          <div className="rows">
            <label className="row">In LaTeX{number.places || paper.problem ? <input className="mono" value={number.name} disabled /> : <TextField mono value={number.name} longest={LONGEST_NAME} onDone={rename} />}</label>
          </div>
          {bad && <p className="warning" role="alert">{bad}</p>}
          <p className="hint">{number.places ? `The paper uses this name in ${many(number.places, 'place')}, so it is fixed.` : 'Only letters. Choose a name that you will remember.'}</p>
          <button className="box paper-wide" onClick={() => copyText(commandOf(number.name))}><Icon name="copy" size={15} />Copy <span className="mono">{commandOf(number.name)}</span></button>
        </Fold>
        <Fold title="Result">
          <div className="rows">
            <div className="row"><span>Report</span><span className="value">{report?.name}</span></div>
            <div className="row"><span>Result</span><span className="value">{number.what}</span></div>
            <div className="row"><span>Sheet</span><span className="value">{project.tables.find((table) => table.id === report?.table)?.name}</span></div>
            <div className="row"><span>All digits</span><span className="value">{number.digits || '–'}</span></div>
          </div>
          {number.problem && <p className="warning" role="status">{number.problem}</p>}
          <button className="box paper-wide" onClick={() => showAnalysis(number.report)}>Open the report</button>
        </Fold>
        <Fold title="How it is written">
          <div className="rows">
            <label className="row">Decimals<DecimalsSelect value={number.is_whole ? 0 : number.decimals} fixed={number.is_whole} onChange={(text) => void setDecimals(text)} /></label>
            <div className="row"><span>Looks like</span><span className="value paper-serif">{number.now || number.old}</span></div>
          </div>
          {number.now && <p className="hint">{unitHint(number)}</p>}
        </Fold>
        <section><button className="box paper-wide" onClick={() => void remove()}>Remove this link</button></section>
      </div>
    </aside>
  )
}

const unitHint = ({ is_p, unit }: PaperNumber) =>
  is_p ? 'The sign is part of the number, so a very small p becomes “< 0.001”. Write only the letter p before it.' : unit ? `The unit stays in your own text: ${unit}.` : 'This number has no unit.'

const DECIMALS = Array.from({ length: 11 }, (_, i) => [String(i), String(i)] as const)

export function DecimalsSelect({ value, fixed, onChange }: { value: number; fixed: boolean; onChange: (text: string) => void }) {
  return fixed ? <input value="0" disabled aria-label="Decimals" /> : <Select value={String(value)} options={DECIMALS} label="Decimals" onChange={onChange} />
}

/** What an approval changes, and the note for the new version */
export function ReviewPanel({ changes }: { changes: PickedChanges }) {
  const { review, setReview } = useApp()
  const kind = (wanted: Place['kind']) => changes.places.filter((place) => place.kind === wanted).length
  const counts = [['Numbers', changes.numbers.length], ['Figures', changes.figures.length], ['Sentences', kind('Sentence')], ['Table rows', kind('Table row')], ['Captions', kind('Caption')], ['Headings', kind('Heading')]] as const
  return (
    <aside className="panel" aria-label="Settings">
      <h2>This review</h2>
      <div className="paper-settings">
        <section>
          <div className="rows">{counts.filter(([name, count]) => count || name !== 'Headings').map(([name, count]) => <div key={name} className="row"><span>{name}</span><strong className="value">{count}</strong></div>)}</div>
        </section>
        <Fold title="Note for this version">
          <label>
            <span className="hint paper-above">You find it again under Versions.</span>
            <input value={review.note} maxLength={200} placeholder="For example: typing error in S4" onChange={(event) => setReview((now) => ({ ...now, note: event.target.value }))} />
          </label>
        </Fold>
        <Fold title="After you approve">
          <p className="hint paper-above">InkScope writes <span className="mono">generated/results.tex</span> and the changed figures. Then compile your paper as always.</p>
          <p className="hint">You can go back to every earlier version.</p>
        </Fold>
      </div>
    </aside>
  )
}

export function VersionsPanel() {
  return (
    <aside className="panel" aria-label="Settings">
      <h2>About versions</h2>
      <div className="paper-settings">
        <section>
          <p className="hint paper-above">A version is made each time you approve. It keeps every linked number and figure as it was in the paper on that day.</p>
          <p className="hint">Your text and your data are not part of a version. Going back changes only the numbers and figures in the paper.</p>
          <p className="hint">Going back makes a new version, so nothing is ever lost.</p>
        </section>
      </div>
    </aside>
  )
}
