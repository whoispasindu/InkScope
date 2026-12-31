import { useState, type FormEvent } from 'react'
import { mainNumbers } from './analysisText.ts'
import { Dialog } from './controls.tsx'
import { askEngine, type AnalysisSettings, type CellPlace } from './engine.ts'
import { useAnswer } from './useAnswer.ts'

const LONGEST_REASON = 200

/** Numbers that the user can see before and after. `key` is the dataset that has the cells. */
export interface Comparison {
  name: string
  analysis: AnalysisSettings
  key: string
  cells: CellPlace[]
}

interface ExcludeDialogProps {
  title: string
  /** What is excluded, such as “C · Sample 2, row 14” */
  text: string
  compare: Comparison | null
  onExclude: (reason: string) => Promise<unknown>
  onClose: () => void
}

/** Asks why a value should not be used, and shows what changes without it. */
export function ExcludeDialog({ title, text, compare, onExclude, onClose }: ExcludeDialogProps) {
  const [reason, setReason] = useState('')
  const [need, setNeed] = useState(false)
  const [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!reason.trim()) return setNeed(true)
    setBusy(true)
    const done = await onExclude(reason)
    setBusy(false)
    if (done) onClose()
  }
  return (
    <Dialog title={title} width={480} onClose={onClose}>
      <p className="dialog-text">{text}</p>
      <form className="dialog-form" onSubmit={(event) => void submit(event)}>
        <label className="field">
          Why?
          <input
            value={reason}
            maxLength={LONGEST_REASON}
            placeholder="For example: the sample slipped in the grip"
            onChange={(event) => {
              setReason(event.target.value)
              setNeed(false)
            }}
          />
        </label>
        {need && <p role="alert" className="warning">Write a reason first. It is saved with the point.</p>}
        {compare && <NowAndWithout compare={compare} />}
        <p className="hint">The value stays in the sheet, marked in gray. Graphs show it as an open gray symbol. No analysis uses it. You can put it back at any time.</p>
        <div className="foot">
          <button type="button" className="box big" onClick={onClose}>Cancel</button>
          <button type="submit" className="main big" disabled={busy}>Exclude</button>
        </div>
      </form>
    </Dialog>
  )
}

function NowAndWithout({ compare }: { compare: Comparison }) {
  const { name, analysis, key: dataset, cells } = compare
  const { value } = useAnswer(JSON.stringify([analysis, dataset, cells]), async (signal) => {
    const numbers = async (without?: CellPlace[]) => {
      const result = await askEngine('run_analysis', without ? { analysis, without } : { analysis }, { signal })
      const place = result.datasets.findIndex((item) => item.key === dataset)
      return place < 0 ? [] : mainNumbers(result, place, analysis.decimals)
    }
    return Promise.all([numbers(), numbers(cells)])
  })
  if (!value) return null
  const [now, without] = value
  return (
    <div className="result-box">
      <table className="result-table">
        <thead>
          <tr><th scope="col">{name}</th><th scope="col">Now</th><th scope="col">Without it</th></tr>
        </thead>
        <tbody>
          {now.map(([title, text], index) => (
            <tr key={title}><th scope="row">{title}</th><td>{text}</td><td><strong>{without[index]?.[1] ?? '–'}</strong></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
