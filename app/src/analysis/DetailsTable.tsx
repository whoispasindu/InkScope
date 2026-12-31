import type { DetailTable } from './details.ts'
import { useReport } from './report.ts'

/** A table about the chosen dataset. A click on a peak shows it in the graph. */
export function DetailsTable({ title, table }: { title: string; table: DetailTable }) {
  const { point, pickPoint, result, place } = useReport()
  if (!table.rows.length) return <p className="report-note">No result yet.</p>
  return (
    <div className="report-table" tabIndex={0} role="region" aria-label={`${title}, table`}>
      <table className="result-table">
        <thead><tr>{table.heads.map((head, i) => <th key={i} scope="col" title={head.tip}>{head.text}</th>)}</tr></thead>
        <tbody>
          {table.rows.map(({ name, tip, cells, peak }) => {
            const show = peak && (() => pickPoint({ chart: 'picture', dataset: result!.datasets[place].key, row: peak.row, peak: true }))
            return (
              <tr key={name} className={peak ? (point?.peak && point.row === peak.row ? 'chosen' : undefined) : 'still'} onClick={show}>
                <th scope="row" title={tip}>{show ? <button title="Show this peak in the graph">{name}</button> : name}</th>
                {cells.map((text, i) => <td key={i}>{text}</td>)}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
