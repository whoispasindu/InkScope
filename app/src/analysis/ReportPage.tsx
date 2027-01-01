import { useMemo, useState, type ReactNode } from 'react'
import { analysisInfo, needsNoX } from '../shared/analysisKinds.ts'
import { resultNumber, withUnit } from '../shared/analysisText.ts'
import { testName } from '../shared/compareWords.ts'
import { Segments } from '../shared/controls.tsx'
import type { AreaDataset, CompareResult, Dataset } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import { joinWords, many, whole } from '../shared/text.ts'
import { useCopyText } from '../shared/useCopyText.ts'
import { reportCharts } from './charts.ts'
import { ChartView } from './ChartView.tsx'
import { CheckList } from './CheckList.tsx'
import { canChooseLook, type GroupLook } from './compareCharts.ts'
import { testFinding } from './compareSentences.ts'
import { compareWarnings } from './compareWarnings.ts'
import { detailTables } from './details.ts'
import { DetailsTable } from './DetailsTable.tsx'
import { datasetName, placeColor, useReport, type ClickMode } from './report.ts'
import { sectionsOf, type Section } from './sections.ts'
import { reportTables, sameUnits, type ReportTable } from './tables.ts'
import { TestCards } from './TestCards.tsx'
import { useChooseTest } from './useChooseTest.ts'
import { rangeText, sentence } from './words.ts'

const VIEWS = [['part', 'Range'], ['all', 'All data']] as const
const LOOKS = [['box', 'Box'], ['violin', 'Violin'], ['values', 'Values']] as const
const MODES: Record<ClickMode, string> = { look: 'Look', peak: 'Add a peak', baseline: 'Baseline points' }

interface ReportPageProps {
  /** The IDs of the folded sections */
  folded: ReadonlySet<string>
  onFold: (id: string) => void
  onShowData: () => void
}

/** The report: what it is about, what needs attention, and all its sections. */
export function ReportPage({ folded, onFold, onShowData }: ReportPageProps) {
  const { result, settings, problem, busy, place, table, change, mode, setMode, addPeak, flipKnot } = useReport()
  const [view, setView] = useState<'part' | 'all'>(settings.kind === 'line' || settings.kind === 'curve' ? 'part' : 'all')
  const [look, setLook] = useState<GroupLook>('box')
  const all = settings.range === 'all' || view === 'all'
  const groupName = table.columns.find((column) => column.id === settings.group)?.name ?? ''
  const tables = useMemo(() => (result ? reportTables(result, settings.decimals) : {}), [result, settings.decimals])
  const charts = useMemo(() => (result?.datasets.length ? reportCharts(result, place, all, groupName, settings, look) : {}), [result, place, all, groupName, settings, look])
  const details = useMemo(() => (result?.datasets.length ? detailTables(result, place, settings, table) : {}), [result, place, settings, table])
  const isSignal = settings.kind === 'peaks' || settings.kind === 'smooth'
  const modes = (['look', ...(settings.kind === 'peaks' ? ['peak'] : []), ...(isSignal && settings.signal.baseline === 'points' ? ['baseline'] : [])] as ClickMode[]).map((id) => [id, MODES[id]] as const)
  const onPlace = { look: undefined, peak: addPeak, baseline: flipKnot }[mode]

  const content = (section: Section): ReactNode => {
    if (section.id === 'steps') return result?.kind === 'area' && <Steps dataset={result.datasets[place]} />
    if (section.id === 'checks') return <CheckList />
    if (section.id === 'choose' || section.id === 'other') return <TestCards />
    return (
      <>
        {tables[section.id] && <NumbersTable title={section.title} table={tables[section.id]} />}
        {details[section.id] && <DetailsTable title={section.title} table={details[section.id]} />}
        {section.words && <Words section={section.id} />}
        {charts[section.id] && <ChartView chart={charts[section.id]} onPlace={section.id === 'picture' ? onPlace : undefined} />}
        {section.id === 'result' && result?.kind === 'compare' && <p className="report-note">{testFinding(result, settings, table)?.effect}</p>}
        {charts[section.id]?.note && <p className="report-note">{charts[section.id].note}</p>}
        {charts[section.id] && !isSignal && settings.kind !== 'compare' && result!.datasets.length > charts[section.id].shown.length && <p className="report-note">The graph shows {charts[section.id].shown.length} of {whole(result!.datasets.length)} datasets. Click a row in the first table to see another one.</p>}
      </>
    )
  }
  return (
    <div className="report-scroll" tabIndex={0} role="region" aria-label="Report" aria-busy={busy}>
      <div className={busy ? 'report busy' : 'report'}>
        <ReportHead onShowData={onShowData} />
        {problem && <Warning text={problem} />}
        {result?.kind === 'compare' && <CompareWarnings result={result} />}
        {result && result.kind !== 'compare' && result.datasets.length > 1 && !sameUnits(result) && <Warning text="These columns have different units. Compare only numbers with the same unit." />}
        {result?.datasets.filter((dataset) => dataset.problem && !(result.kind === 'compare' && result.compare.problem)).map((dataset) => (
          <Warning key={dataset.key} text={`${datasetName(dataset)}: ${dataset.problem}`}>
            {settings.kind === 'area' && settings.gap === 'stop' && dataset.problem.includes('Join the points') && <button className="box" onClick={() => change({ gap: 'join' })}>Join the points</button>}
            {settings.kind === 'curve' && settings.curve.function !== 'own' && settings.curve.parameters.some((one) => !one.fixed && one.start !== null) && (
              <button className="box" onClick={() => change({ curve: { parameters: settings.curve.parameters.map((one) => (one.fixed ? one : { ...one, start: null })) } })}>Use automatic starts</button>
            )}
          </Warning>
        ))}
        {result?.datasets.flatMap((dataset) => warningsOf(dataset).map((text) => <Warning key={`${dataset.key} ${text}`} text={result.datasets.length > 1 ? `${datasetName(dataset)}: ${text}` : text} />))}
        {result?.kind === 'peaks' && result.datasets.filter((dataset) => dataset.more?.fit_problem).map((dataset) => (
          <Warning key={dataset.key} text={`${result.datasets.length > 1 ? `${datasetName(dataset)}: ` : ''}The peaks are not fitted. ${dataset.more!.fit_problem} The table shows the measured peaks.`}>
            <button className="box" onClick={() => change({ signal: { shape: 'none' } })}>Do not fit</button>
          </Warning>
        ))}
        {result && sectionsOf(settings, result, place, mode).map((section) => {
          const open = !folded.has(section.id)
          return (
            <section key={section.id} className="report-section" data-section={section.id} aria-label={section.title}>
              <header>
                <button aria-expanded={open} onClick={() => onFold(section.id)}>
                  <Icon name={open ? 'down' : 'next'} size={14} />
                  {section.id === 'picture' && settings.kind === 'area' && result.datasets[place] ? `Area under ${datasetName(result.datasets[place])}` : section.title}
                </button>
                {section.id === 'picture' && settings.range !== 'all' && !needsNoX(settings.kind) && !isSignal && <Segments value={view} options={VIEWS} label="Show" onChange={setView} />}
                {section.id === 'picture' && result.kind === 'compare' && canChooseLook(result, settings) && <Segments value={look} options={LOOKS} label="Show" onChange={setLook} />}
                {section.id === 'picture' && modes.length > 1 && <Segments value={mode} options={modes} label="A click" onChange={setMode} />}
              </header>
              {open && content(section)}
              {open && section.note && <p className="report-note">{section.note}</p>}
            </section>
          )
        })}
      </div>
    </div>
  )
}

const warningsOf = ({ more }: Dataset) => (more && 'warnings' in more ? more.warnings : [])

/** What stands in the way of a test, or what the user should know about the chosen one */
function CompareWarnings({ result }: { result: CompareResult }) {
  const { settings, change } = useReport()
  const chooseTest = useChooseTest()
  return (
    <>
      {result.compare.problem && <Warning text={result.compare.problem} />}
      {compareWarnings(result, settings).map(({ text, action }) => (
        <Warning key={text} text={text}>{action && <button className="box" onClick={() => (action.test ? chooseTest(action.test) : change({ compare: action.changes }))}>{action.name}</button>}</Warning>
      ))}
    </>
  )
}

function ReportHead({ onShowData }: { onShowData: () => void }) {
  const { analysis, settings, table, result } = useReport()
  const { icon, name } = analysisInfo(settings.kind)
  const letter = (id: string) => table.columns.find((column) => column.id === id)?.letter ?? ''
  const letters = settings.ys.map(letter)
  const listed = letters.length > 6 ? `${letters.slice(0, 5).join(', ')} and ${letters.length - 5} more` : joinWords(letters)
  const excluded = result?.datasets.reduce((sum, dataset) => sum + dataset.excluded.length, 0) ?? 0
  return (
    <section className="report-head" aria-label="About this report">
      <div>
        <Icon name={icon} color="var(--icon-purple)" />
        <h2 className="cut">{analysis.name}</h2>
        {settings.kind === 'compare' ? <span>{testName(settings.compare) || 'No test chosen yet'}</span> : !analysis.name.startsWith(name) && <span>{name}</span>}
        <span className="project-space" />
        <span className="report-follows" title="The report calculates again when the data changes."><Icon name="okay" size={15} />Follows the data</span>
      </div>
      <div>
        <button className="report-source" onClick={onShowData}>
          <Icon name="link" size={15} />
          {table.name}: {letters.length === 1 ? 'column' : 'columns'} {listed}{settings.group && `, grouped by ${letter(settings.group)}`}{settings.compare.question === 'factors' && settings.compare.second && ` and ${letter(settings.compare.second)}`}
        </button>
        <span>{rangeText(settings, result?.datasets[0])}</span>
        {excluded > 0 && <span className="report-excluded"><Icon name="cross" size={14} />{many(excluded, 'point')} excluded</span>}
      </div>
    </section>
  )
}

function Warning({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="report-warning" role="status">
      <Icon name="warn" />
      <span>{text}</span>
      {children}
    </div>
  )
}

/** One row for each dataset. A click chooses the dataset for the sentence and the graphs. */
function NumbersTable({ title, table }: { title: string; table: ReportTable }) {
  const { result, place, pickDataset } = useReport()
  const { datasets } = result!
  const same = sameUnits(result!)
  return (
    <div className="report-table" tabIndex={0} role="region" aria-label={`${title}, table`}>
      <table className="result-table">
        <thead><tr>{table.heads.map((head, i) => <th key={i} scope="col" title={head.tip}>{head.text}</th>)}</tr></thead>
        <tbody>
          {datasets.map((dataset, row) => (
            <tr key={dataset.key} className={row === place && datasets.length > 1 ? 'chosen' : undefined} onClick={() => pickDataset(row)}>
              <th scope="row">
                <button aria-pressed={row === place} title={datasetName(dataset)}>
                  <span className="chart-key" style={{ background: placeColor(result, row) }} />
                  <span className="cut">{datasetName(dataset)}{!same && dataset.units.y && ` (${dataset.units.y})`}</span>
                </button>
              </th>
              {table.rows[row].map((text, i) => <td key={i}>{text}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Words({ section }: { section: string }) {
  const { result, place, settings, table } = useReport()
  const copyText = useCopyText()
  const words = sentence(result!, place, settings, table, section)
  return words && (
    <div className="report-words">
      <p>{words}</p>
      <button className="box" title="Copy this sentence for your paper" onClick={() => copyText(words)}><Icon name="copy" size={15} />Copy</button>
    </div>
  )
}

/** The area between each two points, and the total until there. A click shows the row in the data. */
function Steps({ dataset }: { dataset: AreaDataset }) {
  const { settings, showRow } = useReport()
  if (!dataset.more) return <p className="report-note">There is no area for {datasetName(dataset)} yet.</p>
  const show = (value: number) => resultNumber(value, settings.decimals)
  const { steps } = dataset.more
  const left = dataset.numbers!.count - 1 - steps.length
  return (
    <>
      <div className="report-table" tabIndex={0} role="region" aria-label="Between the points, table">
        <table className="result-table">
          <thead><tr><th scope="col">{withUnit(dataset.x_name, dataset.units.x)}</th><th scope="col">Row</th><th scope="col">{withUnit('Area of this step', dataset.units.area)}</th><th scope="col">Total</th></tr></thead>
          <tbody>
            {steps.map((step) => (
              <tr key={step.row} onClick={() => showRow(dataset.y, step.row)}>
                <th scope="row"><button title="Show this row in the data">{show(step.x_from)} to {show(step.x_to)}</button></th>
                <td>{whole(step.row)}</td><td>{show(step.area)}</td><td>{show(step.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="report-note">{datasetName(dataset)}. Click a row to see it in the data.{left > 0 && ` The table shows the first ${whole(steps.length)} steps. ${whole(left)} more are in the total.`}</p>
    </>
  )
}
