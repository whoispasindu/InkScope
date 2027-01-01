import { useState, type FormEvent } from 'react'
import { useApp, type AppState } from '../shared/app.ts'
import { Dialog, Segments, Select } from '../shared/controls.tsx'
import type { Project } from '../shared/engine.ts'
import { askPaper, type Paper } from '../shared/manuscript/paperEngine.ts'
import { useAnswer } from '../shared/useAnswer.ts'
import { useCopyText } from '../shared/useCopyText.ts'
import { Picture } from './PaperPicture.tsx'
import { DecimalsSelect } from './PaperPanel.tsx'
import { commandOf, figureCode, nameProblem } from './paperWords.ts'
import { useNewFigures } from './useNewFigures.ts'

interface LinkDialogProps {
  project: Project
  paper: Paper
  start: NonNullable<AppState['linking']>
  onClose: () => void
  /** Gets the ID of a new number, to show its settings */
  onLinked: (number: string) => void
}

const KINDS = [['number', 'Number'], ['graph', 'Graph']] as const

/** Chooses a result of a report and its name in LaTeX, or a graph. */
export function LinkDialog({ project, paper, start, onClose, onLinked }: LinkDialogProps) {
  const [kind, setKind] = useState(start.kind ?? (start.figure ? 'graph' : 'number'))
  return (
    <Dialog title="Link a number or graph" width={600} onClose={onClose}>
      <div className="paper-kinds"><Segments value={kind} options={KINDS} label="Kind" onChange={setKind} /></div>
      {kind === 'number' ? <NumberForm project={project} paper={paper} start={start.report} onClose={onClose} onLinked={onLinked} /> : <GraphForm project={project} start={start.figure} onClose={onClose} />}
    </Dialog>
  )
}

function NumberForm({ project, paper, start, onClose, onLinked }: { project: Project; paper: Paper; start?: string; onClose: () => void; onLinked: (number: string) => void }) {
  const { changePaper, say } = useApp()
  const reports = project.analyses.filter((item) => item.kind !== 'smooth')
  const [report, setReport] = useState(start ?? reports.at(-1)?.id ?? '')
  const [picked, setPicked] = useState('')
  const [typed, setTyped] = useState<string | null>(null)
  const [decimals, setDecimals] = useState<number | null>(null)
  const { value, problem, busy } = useAnswer(report, async (signal) => (report ? { report, ...(await askPaper('paper_results', { report }, signal)) } : null))
  const results = value?.report === report ? value.results : []
  const chosen = results.find((result) => result.key === picked) ?? results.find((result) => !result.linked)
  const name = typed ?? chosen?.short ?? ''
  const places = chosen ? (chosen.is_whole ? 0 : (decimals ?? chosen.decimals)) : 0
  const bad = chosen ? nameProblem(name.trim(), paper.review) : ''
  const choose = (key: string) => {
    setPicked(key)
    setTyped(null)
    setDecimals(null)
  }
  const link = async (event: FormEvent) => {
    event.preventDefault()
    if (!chosen || bad) return
    const made = await changePaper('link_number', { report, result: chosen.key, name: name.trim(), decimals: places })
    if (!made) return
    onLinked(made.link)
    onClose()
    say(made.waits ? `Linked. \\${name.trim()} goes into the paper with the changes that wait for your review.` : `Linked. Now write ${commandOf(name.trim())} in your text.`)
  }
  if (!reports.length) {
    return (
      <>
        <p className="hint">This project has no report with numbers yet. Make one on the Analysis tab first.</p>
        <div className="foot"><button className="box big" onClick={onClose}>Close</button></div>
      </>
    )
  }
  return (
    <form className="dialog-form" onSubmit={(event) => void link(event)}>
      <div className="paper-scroll">
        <label className="row">From<Select value={report} options={reports.map((item) => [item.id, item.name] as const)} onChange={(id) => {
          setReport(id)
          choose('')
        }} /></label>
        {results.length > 0 && (
          <div className="paper-results" role="radiogroup" aria-label="Result">
            {results.map((result) => (
              <button key={result.key} type="button" role="radio" aria-checked={result === chosen} disabled={Boolean(result.linked)} onClick={() => choose(result.key)}>
                <span className="choice-dot" />
                <span className="cut" title={result.name}>{result.name}</span>
                {result.linked && <small>linked as \{result.linked}</small>}
                <span className="paper-result-value">{result.texts[result === chosen ? places : result.is_whole ? 0 : result.decimals]}{result.unit && result.unit.length < 8 ? ` ${result.unit}` : ''}</span>
              </button>
            ))}
          </div>
        )}
        {(problem || value?.problem) && !busy && <p className="warning" role="status">{problem || value?.problem}</p>}
        {results.length > 0 && !chosen && <p className="hint">Every result of this report is linked already.</p>}
        {chosen && (
          <>
            <div className="paper-name">
              <label className="field">Name in LaTeX<input className="mono" value={name} maxLength={40} spellCheck={false} onChange={(event) => setTyped(event.target.value)} /></label>
              <label className="field">Decimals<DecimalsSelect value={places} fixed={chosen.is_whole} onChange={(text) => setDecimals(Number(text))} /></label>
            </div>
            {bad ? <p className="warning" role="alert">{bad}</p> : <p className="hint">Write <span className="mono">{commandOf(name.trim())}</span> in your text. In the paper it becomes {chosen.texts[places]}.</p>}
          </>
        )}
      </div>
      <div className="foot">
        <button type="button" className="box big" onClick={onClose}>Cancel</button>
        <button type="submit" className="main big" disabled={!chosen || Boolean(bad)}>Link this number</button>
      </div>
    </form>
  )
}

function GraphForm({ project, start, onClose }: { project: Project; start?: string; onClose: () => void }) {
  const { changePaper } = useApp()
  const copyText = useCopyText()
  const free = [...project.graphs, ...project.figures].filter((item) => !project.paper.figures.includes(item.id))
  const [picked, setPicked] = useState(free.some((item) => item.id === start) ? start! : (free[0]?.id ?? ''))
  const { figures, busy } = useNewFigures(project, picked ? [picked] : [])
  const drawn = busy ? undefined : figures[picked]
  const chosen = free.find((item) => item.id === picked)
  const code = drawn?.name && chosen ? figureCode(drawn.name, chosen.name) : ''
  const link = async (event: FormEvent) => {
    event.preventDefault()
    if (!drawn?.file || !chosen) return
    const made = await changePaper('link_figure', { figure: picked, file: drawn.file })
    if (!made) return
    onClose()
    copyText(figureCode(made.name, chosen.name), made.waits ? 'Linked, and the text is copied. The picture goes into the paper with the changes that wait for your review.' : 'Linked, and the text is copied. Paste it into your paper.')
  }
  return (
    <form className="dialog-form" onSubmit={(event) => void link(event)}>
      <div className="paper-scroll">
        {!free.length && <p className="hint">{project.graphs.length ? 'Every graph of this project is linked already.' : 'This project has no graph yet. Make one on the Graph tab first.'}</p>}
        {free.length > 0 && <label className="row">Graph<Select value={picked} options={free.map((item) => [item.id, item.name] as const)} onChange={setPicked} /></label>}
        {start && !free.some((item) => item.id === start) && <p className="hint">The graph that you came from is linked already.</p>}
        {drawn?.problem && <p className="warning" role="status">{drawn.problem}</p>}
        {picked && !drawn?.problem && (
          <div className="paper-graph">
            <Picture data={drawn?.picture ?? ''} label={chosen?.name ?? ''} />
            <div>
              <p>InkScope gives you this text. The caption can use linked numbers too. After you paste it, the words are yours.</p>
              <pre className="paper-code" tabIndex={0}>{code}</pre>
            </div>
          </div>
        )}
      </div>
      <div className="foot">
        <button type="button" className="box big" onClick={onClose}>Cancel</button>
        <button type="submit" className="main big" disabled={!drawn?.file}>Link and copy the text</button>
      </div>
    </form>
  )
}
