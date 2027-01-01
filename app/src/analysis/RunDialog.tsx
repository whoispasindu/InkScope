import { useState, type FormEvent } from 'react'
import { useApp } from '../shared/app.ts'
import { mainNumbers } from '../shared/analysisText.ts'
import { Dialog } from '../shared/controls.tsx'
import { askEngine, EngineProblem, type AnalysisSettings, type Table } from '../shared/engine.ts'
import { freeName } from '../shared/freeName.ts'
import { useAnswer } from '../shared/useAnswer.ts'
import { datasetName, useReport } from './report.ts'

/** More sheets than this are not checked at once. */
const MOST_SHEETS = 60

interface Fit {
  table: Table
  /** Null if the sheet has no such columns */
  analysis: AnalysisSettings | null
  notes: string[]
}

/** Makes a new report with the same settings for another sheet. */
export function RunDialog({ onClose }: { onClose: () => void }) {
  const { project, analysis, table: current, settings, result } = useReport()
  const { change, showAnalysis, say } = useApp()
  const [picked, setPicked] = useState<string | null>(null)
  const [typed, setTyped] = useState<string | null>(null)
  const others = project.tables.filter((table) => table.id !== current.id).slice(0, MOST_SHEETS)
  const { value: fits } = useAnswer(JSON.stringify([settings, others.map((table) => [table.id, table.version])]), (signal) =>
    Promise.all(
      others.map(async (table): Promise<Fit> => {
        try {
          return { table, ...(await askEngine('move_analysis', { analysis: settings, table: table.id }, { signal })) }
        } catch (error) {
          if (error instanceof EngineProblem && error.cancelled) throw error
          return { table, analysis: null, notes: [error instanceof Error ? error.message : String(error)] }
        }
      }),
    ),
  )
  const chosen = fits?.find((fit) => fit.table.id === picked) ?? fits?.find((fit) => fit.analysis && !fit.notes.length) ?? null
  const name = typed ?? (chosen ? freeName(`${analysis.name} of ${chosen.table.name}`, project.analyses) : '')
  const hasExcluded = result?.datasets.some((dataset) => dataset.excluded.length) ?? false

  const make = async (event: FormEvent) => {
    event.preventDefault()
    if (!chosen?.analysis) return
    const made = await change('add_analysis', { name: name.trim() || analysis.name, analysis: chosen.analysis })
    if (!made) return
    onClose()
    showAnalysis(made.analysis)
    say(`The new report is ready. “${analysis.name}” did not change.`)
  }
  const none = fits?.every((fit) => !fit.analysis)
  return (
    <Dialog title={`Run “${analysis.name}” on another sheet`} width={560} onClose={onClose}>
      <p className="dialog-text">You get a new report with the same settings. This one does not change.</p>
      <form className="dialog-form" onSubmit={(event) => void make(event)}>
        <div className="run-scroll">
          {others.length === 0 ? <p className="hint">This project has only one sheet. Import another one first.</p> : (
            <div className="run-sheets" role="radiogroup" aria-label="Sheet">
              {fits?.map((fit) => (
                <button key={fit.table.id} type="button" role="radio" aria-checked={fit === chosen} disabled={!fit.analysis} title={fit.notes.join(' ')} onClick={() => setPicked(fit.table.id)}>
                  <span className="choice-dot" />
                  <span className="cut">{fit.table.name}</span>
                  <small>{!fit.analysis ? 'Other columns' : fit.notes.length ? 'Other units' : 'Same columns and units'}</small>
                </button>
              ))}
            </div>
          )}
          {none && others.length > 0 && <p className="warning" role="status">No other sheet has the same columns.</p>}
          {chosen?.analysis && (
            <>
              <Preview from={current.name} fit={chosen} analysis={chosen.analysis} />
              {chosen.notes.map((note) => <p key={note} className="warning" role="status">{note}</p>)}
              {hasExcluded && <p className="hint">Excluded points belong to {current.name}. The new report does not take them over.</p>}
              <label className="field">
                Name of the new report
                <input value={name} maxLength={200} onChange={(event) => setTyped(event.target.value)} />
              </label>
            </>
          )}
        </div>
        <div className="foot">
          <button type="button" className="box big" onClick={onClose}>Cancel</button>
          <button type="submit" className="main big" disabled={!chosen?.analysis}>Make the report</button>
        </div>
      </form>
    </Dialog>
  )
}

/** Which column takes the place of which one, and the first result of each. */
function Preview({ from, fit, analysis }: { from: string; fit: Fit; analysis: AnalysisSettings }) {
  const { result: now } = useReport()
  const { value, problem } = useAnswer(JSON.stringify([analysis, fit.table.version]), (signal) => askEngine('run_analysis', { analysis }, { signal }))
  if (problem) return <p className="warning" role="status">{problem}</p>
  if (!value) return null
  const byColumn = !analysis.group
  return (
    <div className="result-box">
      <table className="result-table run-pairs">
        <thead><tr><th scope="col">{byColumn ? from : 'Group'}</th>{byColumn && <th scope="col">{fit.table.name}</th>}<th scope="col">{value.datasets.length ? mainNumbers(value, 0)[0][0] : 'Result'}</th></tr></thead>
        <tbody>
          {value.datasets.map((dataset, place) => (
            <tr key={dataset.key} title={dataset.problem || undefined}>
              {byColumn && <th scope="row" title={now?.datasets[place]?.name}>{now?.datasets[place] ? datasetName(now.datasets[place]) : '–'}</th>}
              <th scope="row" title={dataset.name}>{datasetName(dataset)}</th>
              <td>{dataset.problem ? 'Needs attention' : mainNumbers(value, place, analysis.decimals)[0][1]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
