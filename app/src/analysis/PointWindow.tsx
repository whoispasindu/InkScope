import { needsNoX } from '../shared/analysisKinds.ts'
import { resultNumber, resultX } from '../shared/analysisText.ts'
import { formatNumber } from '../shared/cells.ts'
import { whole } from '../shared/text.ts'
import type { Mark } from './charts.ts'
import { ChartWindow } from './ChartWindow.tsx'
import { datasetName, useReport } from './report.ts'

/** A clicked point: what it is, and what can be done with it. */
export function PointWindow({ mark, left, top }: { mark: Mark; left: number; top: number }) {
  const { addPeak, askExclude, putBack, showRow, settings } = useReport()
  const { dataset, row, state } = mark
  const gone = dataset.excluded.find((point) => point.row === row)
  // In the residuals and in “Every value”, the place in the graph is not the value itself.
  const at = gone ? -1 : [dataset.points, dataset.outside].findIndex((points) => points.row.includes(row))
  const points = at === 1 ? dataset.outside : dataset.points
  const index = points.row.indexOf(row)
  const [x, y] = gone ? [gone.x, gone.y] : [points.x[index], points.y[index]]
  const unit = (text: string) => (text ? ` ${text}` : '')
  return (
    <ChartWindow name="This point" title={datasetName(dataset)} left={left} top={top}>
      <p>
        Row {whole(row)}
        {!needsNoX(settings.kind) && <>, X = {dataset.x_kind === 'date' ? resultX(x, 'date') : formatNumber(x)}{unit(dataset.units.x)}</>}
        <br />
        Y = {formatNumber(y)}{unit(dataset.units.y)}
        {mark.y !== y && (settings.kind === 'line' || settings.kind === 'curve') && <>, residual {resultNumber(mark.y)}</>}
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
        {!gone && settings.kind === 'peaks' && <button className="box" title="Count this point as a peak" onClick={() => addPeak(x)}>Peak</button>}
      </footer>
    </ChartWindow>
  )
}
