import { resultNumber, resultX } from '../shared/analysisText.ts'
import { formatNumber } from '../shared/cells.ts'
import { Icon } from '../shared/Icon.tsx'
import { whole } from '../shared/text.ts'
import type { Mark } from './charts.ts'
import { datasetName, useReport } from './report.ts'

const showIt = (window: HTMLDivElement | null) => window?.scrollIntoView({ block: 'nearest' })

/** The small window beside a clicked point: what it is, and what can be done with it. `left` and `top` go from 0 to 1. */
export function PointWindow({ mark, left, top }: { mark: Mark; left: number; top: number }) {
  const { pickPoint, askExclude, putBack, showRow, settings } = useReport()
  const { dataset, row, state } = mark
  const gone = dataset.excluded.find((point) => point.row === row)
  // In the residuals and in “Every value”, the place in the graph is not the value itself.
  const at = gone ? -1 : [dataset.points, dataset.outside].findIndex((points) => points.row.includes(row))
  const points = at === 1 ? dataset.outside : dataset.points
  const index = points.row.indexOf(row)
  const [x, y] = gone ? [gone.x, gone.y] : [points.x[index], points.y[index]]
  const unit = (text: string) => (text ? ` ${text}` : '')
  return (
    <div ref={showIt} className="chart-point" role="group" aria-label="This point" style={{ left: `${left * 100}%`, top: `${top * 100}%`, transform: `translate(${left > 0.74 ? '-100%' : left < 0.21 ? '0' : '-50%'}, 12px)` }}>
      <header>
        <strong className="cut">{datasetName(dataset)}</strong>
        <button className="tool" title="Close" aria-label="Close" onClick={() => pickPoint(null)}><Icon name="close" size={14} /></button>
      </header>
      <p>
        Row {whole(row)}
        {settings.kind !== 'statistics' && <>, X = {dataset.x_kind === 'date' ? resultX(x, 'date') : formatNumber(x)}{unit(dataset.units.x)}</>}
        <br />
        Y = {formatNumber(y)}{unit(dataset.units.y)}
        {mark.y !== y && settings.kind === 'line' && <>, residual {resultNumber(mark.y)}</>}
        <br />
        {gone ? `Excluded: ${gone.reason}` : state === 'outside' ? 'Outside the range' : 'Used in this report'}
      </p>
      <footer>
        {gone ? (
          <button className="box" onClick={() => putBack(gone.columns.map((column) => ({ row, column })))}>Put back</button>
        ) : (
          <button className="box" onClick={() => askExclude(dataset, row)}>Exclude…</button>
        )}
        <button className="box" title="Show this row in the data" onClick={() => showRow(dataset.y, row)}>Data</button>
      </footer>
    </div>
  )
}
