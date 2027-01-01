import { useState } from 'react'
import { useApp } from '../shared/app.ts'
import { Fold, Select, Switch, TextField } from '../shared/controls.tsx'
import { needsNoX } from '../shared/analysisKinds.ts'
import { askEngine, type AnalysisSettings, type Column } from '../shared/engine.ts'
import { NumberField } from '../shared/graph/panel/NumberField.tsx'
import { dateFieldText, readDate } from '../shared/graph/panel/units.ts'
import { Icon } from '../shared/Icon.tsx'
import { columnLabel } from '../shared/sheet/columns.ts'
import { whole } from '../shared/text.ts'
import { CompareDataPanel } from './CompareDataPanel.tsx'
import { CompareTestPanel } from './CompareTestPanel.tsx'
import { CurvePanel } from './CurvePanel.tsx'
import { datasetColor, datasetName, useReport } from './report.ts'
import { SignalPanel } from './SignalPanel.tsx'
import { useGroupColumns } from './useGroupColumns.ts'

const RANGES = [['all', 'All rows'], ['x', 'A part of X'], ['rows', 'Rows']] as const
const GAPS = [['stop', 'Stop and tell me'], ['join', 'Join the points']] as const
const DECIMALS = [['-1', 'Automatic'], ...Array.from({ length: 7 }, (_, count) => [String(count), String(count)] as const)] as const
/** A longer list would make the panel slow. */
const MOST_LISTED = 60

/** The settings of a report. Each change calculates it again. */
export function AnalysisPanel({ onSave }: { onSave: () => void }) {
  const { settings, change } = useReport()
  return (
    <aside className="panel" aria-label="Analysis settings">
      <h2>Analysis Settings</h2>
      <div className="analysis-settings">
        {settings.kind === 'compare' ? <CompareDataPanel /> : <InputData />}
        <Range />
        {settings.kind === 'compare' && <CompareTestPanel />}
        {settings.kind === 'curve' && <CurvePanel />}
        {(settings.kind === 'peaks' || settings.kind === 'smooth') && <SignalPanel />}
        {(settings.kind === 'statistics' || settings.kind === 'line' || settings.kind === 'area') && <Method />}
        <ExcludedPoints />
        <Fold title="Output">
          <label className="row">
            Decimals
            <Select value={String(settings.decimals)} options={DECIMALS} label="Decimals" onChange={(decimals) => change({ decimals: Number(decimals) })} />
          </label>
          <p className="hint">This changes only what you see. InkScope calculates with all digits.</p>
        </Fold>
      </div>
      <button className="analysis-save" onClick={onSave}><Icon name="save" size={16} />Save results as CSV</button>
    </aside>
  )
}

function InputData() {
  const { say } = useApp()
  const { settings, table, change, result } = useReport()
  const usable = table.columns.filter((column) => column.kind === 'number' && column.id !== settings.x)
  const nearest = result?.datasets[0]?.x
  // Without a chosen X, the X columns of the curves are not offered as Y.
  const taken = new Set(settings.x || settings.kind === 'statistics' ? [] : result?.datasets.map((dataset) => dataset.x))
  const offered = usable.filter((column) => settings.ys.includes(column.id) || !(taken.has(column.id) || (settings.kind !== 'statistics' && column.role === 'X')))
  const listed = offered.slice(0, MOST_LISTED)
  const flip = (column: Column) => {
    if (settings.group) return change({ ys: [column.id] })
    const ys = settings.ys.includes(column.id) ? settings.ys.filter((id) => id !== column.id) : table.columns.filter((item) => item.id === column.id || settings.ys.includes(item.id)).map((item) => item.id)
    if (ys.length) change({ ys })
    else say('A report needs at least one column.')
  }
  const near = table.columns.find((column) => column.id === nearest)
  return (
    <Fold title="Input data">
      <div className="rows">
        <div className="row"><span>Sheet</span><span className="value">{table.name}</span></div>
        {(settings.kind !== 'statistics' || settings.range === 'x') && (
          <label className="row">
            X
            <Select
              value={settings.x}
              options={[['', near && !settings.x ? `Nearest: ${near.letter}` : 'Nearest'], ...table.columns.filter((column) => column.kind !== 'text').map((column) => [column.id, columnLabel(column)] as const)]}
              label="X column"
              onChange={(x) => change({ x, ...(settings.ys.includes(x) && settings.ys.length > 1 ? { ys: settings.ys.filter((id) => id !== x) } : {}) })}
            />
          </label>
        )}
        <div className="analysis-columns" role="group" aria-label="Columns to analyze">
          {listed.map((column) => {
            const on = settings.ys.includes(column.id)
            const label = columnLabel(column)
            return (
              <div key={column.id}>
                <button className="tick" role="checkbox" aria-checked={on} aria-label={`Use ${label}`} onClick={() => flip(column)}><Icon name="tick" size={13} /></button>
                <span className="chart-key" style={{ background: on && !settings.group ? datasetColor(settings.ys.indexOf(column.id)) : 'var(--line-dashed)' }} />
                <span className="cut" title={column.comment ? `${label}. ${column.comment}` : label}>{label}</span>
              </div>
            )
          })}
        </div>
        {settings.kind !== 'statistics' && <GroupBy onlyIfPossible />}
      </div>
      {offered.length > listed.length && <p className="hint">And {whole(offered.length - listed.length)} more columns. Select them in the worksheet to analyze them.</p>}
    </Fold>
  )
}

/** One dataset for each value of a column, such as each material */
function GroupBy({ onlyIfPossible }: { onlyIfPossible?: boolean }) {
  const { settings, table, change } = useReport()
  const suggested = useGroupColumns(table)
  const groups = table.columns.filter((column) => column.id === settings.group || suggested.includes(column.id))
  if (onlyIfPossible && !groups.length) return null
  return (
    <label className="row">
      Group by
      <Select value={settings.group} options={[['', 'Nothing'], ...groups.map((column) => [column.id, columnLabel(column)] as const)]} label="Group by" onChange={(group) => change(group ? { group, ys: settings.ys.slice(0, 1) } : { group })} />
    </label>
  )
}

function Range() {
  const { attempt } = useApp()
  const { settings, table, change, result } = useReport()
  const first = result?.datasets[0]
  const isDate = settings.range === 'x' && first?.x_kind === 'date'
  const unit = settings.range === 'x' && first?.units.x ? ` (${first.units.x})` : ''
  const used = result?.datasets.reduce((sum, dataset) => sum + (dataset.numbers?.count ?? 0), 0) ?? 0
  const missing = result?.datasets.reduce((sum, dataset) => sum + dataset.missing, 0) ?? 0

  /** Begins with the whole range, so nothing changes until the user types a limit. */
  const choose = async (range: AnalysisSettings['range']) => {
    if (range === 'all') return change({ range })
    if (range === 'rows') return change({ range, start: 1, end: Math.max(1, table.rows) })
    const x = first?.x
    if (!x) return change({ range, start: 0, end: 1 })
    const found = first.x_kind === 'number' ? await attempt(() => askEngine('column_statistics', { table: table.id, column: x })) : { min: least(first.points.x), max: most(first.points.x) }
    if (!found) return
    const [start, end] = [found.min ?? 0, found.max ?? 1]
    change({ range, start, end: end > start ? end : start + 1 })
  }
  const field = (name: 'start' | 'end', text: string) =>
    isDate ? (
      <DateField key={name} label={text} value={settings[name]} onChange={(value) => change({ [name]: value })} />
    ) : (
      <NumberField
        key={name} label={text} value={settings[name]} whole={settings.range === 'rows'} min={settings.range === 'rows' ? 1 : undefined}
        check={(value) => ((name === 'start' ? value! < settings.end : value! > settings.start) || (settings.range === 'rows' && value === settings[name === 'start' ? 'end' : 'start']) ? '' : '“To” must be larger than “From”.')}
        onChange={(value) => change({ [name]: value! })}
      />
    )
  const what = settings.range === 'rows' ? ' row' : unit
  return (
    <Fold title="Range">
      <div className="rows">
        <label className="row">Use<Select value={settings.range} options={RANGES} label="Range" onChange={(range) => void choose(range)} /></label>
        {settings.range !== 'all' && (
          <>
            <label className="row"><span>From{what}</span>{field('start', `From${what}`)}</label>
            <label className="row"><span>To{what}</span>{field('end', `To${what}`)}</label>
          </>
        )}
        <div className="row"><span>Points used</span><span className="value">{whole(used)}</span></div>
        {missing > 0 && <div className="row"><span>No value</span><span className="value">{whole(missing)}</span></div>}
      </div>
      {!needsNoX(settings.kind) && <p className="hint">You can also drag across the curve.</p>}
    </Fold>
  )
}

// Not `Math.min(...values)`, because a long curve has too many values for that.
const least = (values: number[]) => (values.length ? values.reduce((a, b) => Math.min(a, b)) : null)
const most = (values: number[]) => (values.length ? values.reduce((a, b) => Math.max(a, b)) : null)

/** A date as text, such as 2026-12-31 or 2026-12-31 14:30 */
function DateField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const [wrong, setWrong] = useState(false)
  const done = (text: string) => {
    const time = readDate(text)
    const good = typeof time === 'number'
    setWrong(!good)
    if (good) onChange(time)
  }
  return (
    <div>
      <TextField label={label} value={dateFieldText(value)} onDone={done} />
      {wrong && <p role="alert" className="warning">Type a date like 2026-12-31.</p>}
    </div>
  )
}

function Method() {
  const { settings, change, result } = useReport()
  const units = result?.datasets[0]?.units
  const isPercent = settings.percent || units?.x === '%'
  return (
    <Fold title="Method">
      <div className="rows">
        {settings.kind === 'statistics' && (
          <>
            <GroupBy />
            <div className="row"><span>SD</span><span className="value">Sample, n − 1</span></div>
          </>
        )}
        {settings.kind === 'line' && (
          <>
            <div className="row"><span>Line</span><span className="value">y = a + b·x</span></div>
            <div className="row"><span>Rule</span><span className="value">Least squares</span></div>
            <div className="row"><span>Points</span><span className="value">All count the same</span></div>
          </>
        )}
        {settings.kind === 'area' && (
          <>
            <div className="row"><span>Rule</span><span className="value">Trapezoids</span></div>
            {isPercent && (
              <div className="row analysis-switch">
                <span>Count 100 % as 1</span>
                <Switch on={settings.percent} label="Count 100 % as 1" onChange={(percent) => change({ percent })} />
              </div>
            )}
            <label className="row">At a gap<Select value={settings.gap} options={GAPS} label="At a gap" onChange={(gap) => change({ gap })} /></label>
          </>
        )}
      </div>
      {settings.kind === 'area' && isPercent && units?.area && <p className="hint">{settings.percent ? `100 % counts as 1, so the area is in ${units.area}.` : `X stays in %, so the unit is ${units.area}.`}</p>}
    </Fold>
  )
}

function ExcludedPoints() {
  const { result, putBack } = useReport()
  const points = result?.datasets.flatMap((dataset) => dataset.excluded.map((point) => ({ dataset, point }))) ?? []
  const cellsOf = (list: typeof points) => list.flatMap(({ point }) => point.columns.map((column) => ({ row: point.row, column })))
  const listed = points.slice(0, MOST_LISTED)
  return (
    <Fold title="Excluded points">
      {points.length === 0 && <p className="hint analysis-none">None. Click a point in the graph to exclude it.</p>}
      <ul className="analysis-excluded">
        {listed.map(({ dataset, point }) => (
          <li key={`${dataset.key} ${point.row}`}>
            <span>{datasetName(dataset)}, row {whole(point.row)}<small>{point.reason}</small></span>
            <button className="box" onClick={() => putBack(cellsOf([{ dataset, point }]))}>Put back</button>
          </li>
        ))}
      </ul>
      {points.length > listed.length && <p className="hint">And {whole(points.length - listed.length)} more.</p>}
      {points.length > 1 && <button className="box analysis-all-back" onClick={() => putBack(cellsOf(points))}>Put all {whole(points.length)} back</button>}
    </Fold>
  )
}
