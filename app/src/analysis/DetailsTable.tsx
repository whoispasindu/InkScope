import type { DetailTable } from './details.ts'
import { useReport } from './report.ts'

/** A table about the chosen dataset. A click on a peak or on two groups shows them in the graph. */
export function DetailsTable({ title, table }: { title: string; table: DetailTable }) {
  const { point, pickPoint, result, place } = useReport()
  if (!table.rows.length) return <p className="report-note">No result yet.</p>
  return (
    <div className="report-table" tabIndex={0} role="region" aria-label={`${title}, table`}>
      <table className="result-table">
        <thead><tr>{table.heads.map((head, i) => <th key={i} scope="col" title={head.tip}>{head.text}</th>)}</tr></thead>
        <tbody>
          {table.rows.map(({ name, tip, cells, peak, pair }) => {
            const chosen = peak ? point?.peak && point.row === peak.row : pair !== undefined && point?.pair && point.row === pair
            const show = peak ? () => pickPoint({ chart: 'picture', dataset: result!.datasets[place].key, row: peak.row, peak: true })
              : pair === undefined ? undefined : () => pickPoint({ chart: 'picture', dataset: '', row: pair, pair: true })
            return (
              <tr key={name} className={show ? (chosen ? 'chosen' : undefined) : 'still'} onClick={show}>
                <th scope="row" title={tip}>{show ? <button title={`Show this ${peak ? 'peak' : 'pair'} in the graph`}>{name}</button> : name}</th>
                {cells.map((text, i) => <td key={i}>{text}</td>)}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
