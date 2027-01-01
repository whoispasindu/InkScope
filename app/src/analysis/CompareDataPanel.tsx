import { useApp } from '../shared/app.ts'
import { QUESTIONS } from '../shared/compareWords.ts'
import { Fold, Select } from '../shared/controls.tsx'
import type { Column, CompareResult } from '../shared/engine.ts'
import { NumberField } from '../shared/graph/panel/NumberField.tsx'
import { Icon } from '../shared/Icon.tsx'
import { columnLabel } from '../shared/sheet/columns.ts'
import { whole } from '../shared/text.ts'
import { withGroup, withQuestion } from './compareChanges.ts'
import { datasetColor, useReport } from './report.ts'
import { useGroupColumns } from './useGroupColumns.ts'

const MOST_LISTED = 60
const NEEDS = { one: 'This question needs one group.', two: 'This question needs two groups. Choose another one to replace one of them.', pairs: 'This question needs two columns. Choose another one to replace one of them.', many: 'This question needs three or more groups.', again: 'This question needs three or more columns.', factors: '' }

/** The question of a comparison, and the data for it: one column with groups, or one column for each group. */
export function CompareDataPanel() {
  const { settings, table, change, result } = useReport()
  const { compare, group, ys } = settings
  const { question } = compare
  const suggested = useGroupColumns(table)
  const groupColumns = table.columns.filter((column) => column.id === group || column.id === compare.second || suggested.includes(column.id))
  const numbers = table.columns.filter((column) => column.kind === 'number')
  const sameRows = question === 'pairs' || question === 'again'
  const unit = table.columns.find((column) => column.id === ys[0])?.unit
  const options = (columns: Column[]) => columns.map((column) => [column.id, columnLabel(column)] as const)
  const groupBy = (next: string) => change({ group: next, ...(next ? { ys: ys.slice(0, 1) } : {}), compare: { groups: [], control: '' } })
  return (
    <>
      <Fold title="Question">
        <div className="rows"><Select value={question} options={QUESTIONS} label="Question" onChange={(next) => change(withQuestion(settings, next, table, suggested))} /></div>
      </Fold>
      <Fold title="Input data">
        <div className="rows">
          <div className="row"><span>Sheet</span><span className="value">{table.name}</span></div>
          {!sameRows && group && <label className="row">Values<Select value={ys[0]} options={options(numbers)} label="Values" onChange={(y) => change({ ys: [y] })} /></label>}
          {!sameRows && <label className="row">Groups<Select value={group} options={[...(question === 'factors' ? [] : [['', 'Each column'] as const]), ...options(groupColumns.filter((column) => column.id !== compare.second))]} label="Groups" onChange={groupBy} /></label>}
          {question === 'factors' && <label className="row">And by<Select value={compare.second} options={[...(compare.second ? [] : [['', 'Choose…'] as const]), ...options(groupColumns.filter((column) => column.id !== group))]} label="And by" onChange={(second) => change({ compare: { second } })} /></label>}
          {sameRows && <div className="row"><span>{question === 'pairs' ? 'One pair' : 'One subject'}</span><span className="value">is one row</span></div>}
          {question === 'one' && <label className="row"><span>Number{unit && ` (${unit})`}</span><NumberField label="Number" value={compare.number} onChange={(number) => change({ compare: { number: number! } })} /></label>}
          {question === 'factors' ? result && <Levels result={result as CompareResult} /> : <Groups columns={numbers} />}
        </div>
      </Fold>
    </>
  )
}

/** The groups that the user can choose: the values of a column, or the columns themselves */
function Groups({ columns }: { columns: Column[] }) {
  const { say } = useApp()
  const { settings: { compare, group, ys }, result, change } = useReport()
  const { all } = (result as CompareResult | null)?.compare ?? { all: [] }
  const used = result?.datasets.map((dataset) => dataset.key) ?? []
  const offered = group ? all.map(({ key, name }) => ({ key, name })) : columns.map((column) => ({ key: column.id, name: columnLabel(column) }))
  const chosen = group ? used : ys.filter((id) => used.includes(id) || compare.question === 'many' || compare.question === 'again')
  const flip = (key: string) => {
    const next = withGroup(compare.question, chosen, offered.map((one) => one.key), key)
    if (!next) return say(NEEDS[compare.question])
    change(group ? { compare: { groups: next.length === all.length ? [] : next } } : { ys: next, compare: { groups: [] } })
  }
  return (
    <div className="analysis-columns" role="group" aria-label="Groups to compare">
      {offered.slice(0, MOST_LISTED).map(({ key, name }) => {
        const place = used.indexOf(key)
        const count = result?.datasets[place]?.numbers?.count
        return (
          <div key={key}>
            <button className="tick" role="checkbox" aria-checked={chosen.includes(key)} aria-label={`Use ${name}`} onClick={() => flip(key)}><Icon name="tick" size={13} /></button>
            <span className="chart-key" style={{ background: place < 0 ? 'var(--line-dashed)' : datasetColor(place) }} />
            <span className="cut" title={name}>{name}</span>
            {count !== undefined && <span className="value">n = {whole(count)}</span>}
          </div>
        )
      })}
    </div>
  )
}

/** The names of both factors. Only the second one has colors in the picture. */
function Levels({ result: { compare: { levels: [first, second] }, datasets } }: { result: CompareResult }) {
  const count = (fits: (place: number) => boolean) => whole(datasets.reduce((sum, dataset, place) => sum + (fits(place) ? (dataset.numbers?.count ?? 0) : 0), 0))
  const line = (name: string, color: string, n: string) => (
    <div key={name}>
      <span className="chart-key" style={{ background: color }} />
      <span className="cut" title={name}>{name}</span>
      <span className="value">n = {n}</span>
    </div>
  )
  return (
    <div className="analysis-columns" role="group" aria-label="Groups to compare">
      {first.map((name, i) => line(name, 'transparent', count((place) => Math.floor(place / second.length) === i)))}
      {second.map((name, j) => line(name, datasetColor(j), count((place) => place % second.length === j)))}
    </div>
  )
}
