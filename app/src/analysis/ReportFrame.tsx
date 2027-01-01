import { useMemo, useState } from 'react'
import { useApp } from '../shared/app.ts'
import { analysisItems } from '../shared/analysisItems.tsx'
import { ANALYSIS_KINDS, analysisInfo, needsNoX, newAnalysis } from '../shared/analysisKinds.ts'
import type { MenuItem } from '../shared/controls.tsx'
import { askApp, askEngine, type Analysis, type AnalysisKind, type CellPlace, type Dataset, type Project } from '../shared/engine.ts'
import { ExcludeDialog } from '../shared/ExcludeDialog.tsx'
import { formatNumber } from '../shared/cells.ts'
import { resultNumber, resultX } from '../shared/analysisText.ts'
import { Icon } from '../shared/Icon.tsx'
import { ProjectFrame } from '../shared/project/ProjectFrame.tsx'
import { RenameButton } from '../shared/project/RenameButton.tsx'
import { SideList } from '../shared/project/SideList.tsx'
import { CellStore } from '../shared/sheet/cellStore.ts'
import { DataBelow } from '../shared/sheet/DataBelow.tsx'
import type { Selection } from '../shared/sheet/sheet.ts'
import { useOpenSheet } from '../shared/sheet/useOpenSheet.ts'
import { useSheetState } from '../shared/sheet/useSheetState.ts'
import { many, whole } from '../shared/text.ts'
import { useAnswer } from '../shared/useAnswer.ts'
import { useStartAnalysis } from '../shared/useStartAnalysis.ts'
import { AnalysisPanel } from './AnalysisPanel.tsx'
import { datasetName, ReportContext, type ChosenPoint, type ClickMode, type Report } from './report.ts'
import { ReportPage } from './ReportPage.tsx'
import { ReportToolbar } from './ReportToolbar.tsx'
import { RunDialog } from './RunDialog.tsx'
import { sectionsOf } from './sections.ts'
import { ShowInGraphDialog } from './ShowInGraphDialog.tsx'
import { withKnot, withoutPeak, withPeak } from './signalChanges.ts'
import { GRAPH_USES, sheetUse } from './uses.ts'

/** One report with everything around it: menus, tools, data, settings and the windows that it opens. */
export function ReportFrame({ project, analysis }: { project: Project; analysis: Analysis }) {
  const { attempt, change, makeAnalysis, say, setProject, showAnalysis } = useApp()
  const openSheet = useOpenSheet()
  const startAnalysis = useStartAnalysis()
  const { id, name, ...settings } = analysis
  const table = project.tables.find((item) => item.id === analysis.table)!

  // The number of decimals only changes what is shown.
  const { value: result, problem, busy } = useAnswer(JSON.stringify([{ ...settings, decimals: 0 }, table.version]), (signal) => askEngine('run_analysis', { analysis: settings }, { signal }))
  const [picked, setPicked] = useState('')
  const [point, pickPoint] = useState<ChosenPoint | null>(null)
  const [excluding, setExcluding] = useState<{ dataset: Dataset; row: number } | null>(null)
  const [dialog, setDialog] = useState<'run' | 'graph' | null>(null)
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set(['start']))
  const [chosenMode, setMode] = useState<ClickMode>('look')
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set())
  const [dataOpen, setDataOpen] = useState(false)
  const sheet = useSheetState(project, table.id)
  const [store] = useState(() => new CellStore(say))
  const place = Math.max(0, result?.datasets.findIndex((dataset) => dataset.key === picked) ?? 0)

  // A mode ends when its settings are gone.
  const mode = (chosenMode === 'peak' && settings.kind !== 'peaks') || (chosenMode === 'baseline' && settings.signal.baseline !== 'points') ? 'look' : chosenMode
  const sections = sectionsOf(settings, result, place, mode)
  const graphUse = GRAPH_USES[settings.kind]
  const flipIn = (list: ReadonlySet<string>, item: string): ReadonlySet<string> => new Set(list.has(item) ? [...list].filter((other) => other !== item) : [...list, item])

  const sendChanges: Report['change'] = (changes) => void change('change_analysis', { analysis: id, changes })
  const putBack = async (cells: CellPlace[]) => {
    if (!(await change('put_back_values', { table: table.id, cells }))) return
    pickPoint(null)
    say(cells.length === 1 ? 'The point is back in every graph and analysis.' : 'These points are back in every graph and analysis.')
  }
  const showRow = async (column: string, row: number) => {
    setDataOpen(true)
    const found = await attempt(() => askEngine('find_row', { table: table.id, row_id: row }))
    if (found === null) return say('A filter hides this row in the sheet.')
    if (found === undefined) return
    const cell = { row: found, column: table.columns.findIndex((item) => item.id === column) }
    sheet.select({ anchor: cell, focus: cell })
  }
  const addPeak = (x: number) => {
    const dataset = result?.kind === 'peaks' ? result.datasets[place] : undefined
    if (!dataset) return
    const added = withPeak(settings.signal, dataset, dataset.more?.peaks ?? [], x)
    if (!added) return say('There is already a peak here.')
    pickPoint(null)
    sendChanges({ signal: added.changes })
    say(`Peak added at ${resultNumber(added.at, settings.decimals)}.`)
  }
  const removePeak: Report['removePeak'] = (peak) => {
    pickPoint(null)
    sendChanges({ signal: withoutPeak(settings.signal, result!.datasets[place].key, peak) })
    say('Peak removed. Undo brings it back.')
  }
  const flipKnot: Report['flipKnot'] = (x, y, reach) => {
    const dataset = result?.datasets[place]
    if (dataset) sendChanges({ signal: withKnot(settings.signal, dataset.key, Number(x.toPrecision(7)), y, reach) })
  }
  /** A single cell of the data also chooses its point in the report. */
  const pickCells = (selection: Selection) => {
    sheet.select(selection)
    const { anchor, focus } = selection
    if (!result || anchor.row !== focus.row || anchor.column !== focus.column || focus.row >= sheet.shownRows) return
    const row = table.view ? store.rowId(focus.row, focus.column) : focus.row + 1
    const column = table.columns[focus.column].id
    const has = (dataset: Dataset) => dataset.points.row.includes(row!) || dataset.excluded.some((item) => item.row === row) || dataset.outside.row.includes(row!)
    const dataset = row === undefined ? undefined : [...result.datasets].sort((a, b) => Number(b.y === column) - Number(a.y === column)).find((item) => (item.y === column || item.x === column) && has(item))
    if (!dataset) return pickPoint(null)
    setPicked(dataset.key)
    pickPoint({ chart: 'picture', dataset: dataset.key, row: row! })
  }

  const add = (kind: AnalysisKind) => {
    const { table: sheetId, ys, x, group, decimals, start, end, range } = settings
    // The new report uses the same data. Columns that were chosen without an X may not be curves, so then it begins anew.
    if (kind === 'compare') return void startAnalysis(kind, table, ys, group)
    if (needsNoX(settings.kind) && !needsNoX(kind)) return void startAnalysis(kind, table, group ? [] : ys)
    void makeAnalysis(newAnalysis(kind, { table: sheetId, ys, x, group, decimals, range, start, end }))
  }
  const save = async () => {
    const saved = await attempt(() => askApp('saveResults', { analysis: id, name: `${name} results` }))
    if (saved) say(`Saved ${many(saved.rows, 'row')} in “${saved.file}”.`)
  }
  const copy = async () => {
    if (await attempt(() => askApp('copyResults', { analysis: id }))) say('Copied. Paste the results into Excel or Word.')
  }
  const makeSheet = async () => {
    const made = await attempt(() => askEngine('sheet_from_results', { analysis: id }))
    if (!made) return
    setProject(made.project)
    const added = made.project.tables.find((item) => item.id === made.table)
    if (added) say(`The new sheet “${added.name}” has these results. It does not change when this report changes.`, { text: 'Show', run: () => openSheet(added) })
  }
  const remove = async () => {
    if (await change('remove_analysis', { analysis: id })) say(`“${name}” is deleted. Undo brings it back.`)
  }
  const uses: MenuItem[] = [
    { text: 'Copy the results', run: () => void copy() },
    { text: 'Save as CSV', run: () => void save() },
    { text: sheetUse(settings.kind), run: () => void makeSheet() },
    { text: graphUse?.title ?? 'Show in a graph', off: !graphUse, run: () => setDialog('graph') },
  ]
  const fold = (section: string) => setFolded((now) => flipIn(now, section))
  const allFolded = sections.every((section) => folded.has(section.id))
  const goTo = (section: string) => {
    setFolded((now) => new Set([...now].filter((item) => item !== section)))
    requestAnimationFrame(() => document.querySelector(`[data-section="${section}"]`)?.scrollIntoView({ block: 'start' }))
  }
  const used = result?.datasets.reduce((sum, dataset) => sum + (dataset.numbers?.count ?? 0), 0) ?? 0

  const report = useMemo<Report>(
    () => ({
      project, table, analysis, settings, result, problem, busy, change: sendChanges, place, point,
      pickDataset: (next) => setPicked(result?.datasets[next]?.key ?? ''),
      pickPoint, addPeak, removePeak, flipKnot, mode, setMode, hidden,
      flipHidden: (line) => setHidden((now) => flipIn(now, line)),
      askExclude: (dataset, row) => setExcluding({ dataset, row }),
      putBack: (cells) => void putBack(cells),
      showRow: (column, row) => void showRow(column, row),
      goTo,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the functions only use what is listed here
    [project, analysis, result, problem, busy, place, point, mode, hidden, sheet.select, change],
  )
  return (
    <ReportContext value={report}>
      <ProjectFrame
        project={project}
        analysis={id}
        onSheet={(item) => openSheet(project.tables.find((other) => other.id === item)!)}
        file={[{ text: 'Save results as CSV', run: () => void save() }]}
        edit={[{ text: 'Copy the results', run: () => void copy() }, { text: 'Delete this report', run: () => void remove() }]}
        view={[{ text: `${dataOpen ? 'Hide' : 'Show'} data`, run: () => setDataOpen(!dataOpen) }]}
        menus={[{ name: 'Analysis', items: [...ANALYSIS_KINDS.map(({ kind, name: text }) => ({ text, run: () => add(kind) })), { text: 'Run on another sheet', run: () => setDialog('run') }, ...uses.slice(2)] }]}
        side={(done) => (
          <SideList name="Report Outline">
            {sections.map((section) => (
              <button key={section.id} className="leaf side-leaf" onClick={() => {
                goTo(section.id)
                done()
              }}>
                <Icon name="next" size={13} />
                <span className="cut">{section.title}</span>
              </button>
            ))}
          </SideList>
        )}
        panelName="analysis settings"
        panel={<AnalysisPanel onSave={() => void save()} />}
        status={
          <>
            <span className="cut">{name.startsWith(analysisInfo(settings.kind).name) ? name : `${name} · ${analysisInfo(settings.kind).name}`}</span>
            <span className="project-space" />
            <span>{many(used, 'point')} used</span>
          </>
        }
      >
        <ReportToolbar
          kinds={analysisItems(add)} uses={uses} onRun={() => setDialog('run')} allFolded={allFolded} dataOpen={dataOpen} onData={() => setDataOpen(!dataOpen)}
          onFoldAll={() => setFolded(new Set(allFolded ? [] : sections.map((section) => section.id)))}
          rename={<RenameButton what="report" name={name} onRename={(next) => sendChanges({ name: next })} />}
        />
        <ReportPage folded={folded} onFold={fold} onShowData={() => setDataOpen(true)} />
        {dataOpen && <DataBelow sheet={{ ...sheet, select: pickCells }} store={store} onClose={() => setDataOpen(false)} />}
        <div className="report-tabs" role="group" aria-label="Reports">
          {project.analyses.map((item) => (
            <button key={item.id} aria-current={item.id === id ? 'true' : undefined} title={analysisInfo(item.kind).name} onClick={() => showAnalysis(item.id)}>
              <Icon name={analysisInfo(item.kind).icon} size={16} color="var(--icon-purple)" />
              <span className="cut">{item.name}</span>
            </button>
          ))}
        </div>
      </ProjectFrame>
      {dialog === 'run' && <RunDialog onClose={() => setDialog(null)} />}
      {dialog === 'graph' && <ShowInGraphDialog onClose={() => setDialog(null)} />}
      {excluding && (
        <ExcludeDialog
          title="Exclude this point?"
          text={pointText(excluding.dataset, excluding.row, settings.kind)}
          compare={{ name, analysis: settings, key: excluding.dataset.key, cells: [{ row: excluding.row, column: excluding.dataset.y }] }}
          onExclude={async (reason) => {
            const done = await change('exclude_values', { table: table.id, cells: [{ row: excluding.row, column: excluding.dataset.y }], reason })
            if (done) {
              pickPoint(null)
              say('Excluded. Undo or “Put back” brings it back.')
            }
            return done
          }}
          onClose={() => setExcluding(null)}
        />
      )}
    </ReportContext>
  )
}

/** “B · Stress, row 14: X = 50 %, Y = 91 kPa” */
function pointText(dataset: Dataset, row: number, kind: AnalysisKind): string {
  const points = dataset.points.row.includes(row) ? dataset.points : dataset.outside
  const at = points.row.indexOf(row)
  const unit = (text: string) => (text ? ` ${text}` : '')
  const x = needsNoX(kind) ? '' : `X = ${dataset.x_kind === 'date' ? resultX(points.x[at], 'date') : formatNumber(points.x[at])}${unit(dataset.units.x)}, `
  return `${datasetName(dataset)}, row ${whole(row)}: ${x}Y = ${formatNumber(points.y[at])}${unit(dataset.units.y)}`
}
