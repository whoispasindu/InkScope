import { many } from '../../shared/text.ts'
import './editorWindows.css'
import type { LineDifference } from './textDifferences.ts'

interface DifferenceTableProps {
  differences: LineDifference[]
  /** How many other lines are different too */
  more: number
  /** What the two texts are */
  first: string
  second: string
}

/** The lines that are different in two texts, next to each other */
export function DifferenceTable({ differences, more, first, second }: DifferenceTableProps) {
  return (
    <div className="result-box editor-compare-box" tabIndex={0} role="region" aria-label="Different lines">
      <table className="result-table editor-compare">
        <thead>
          <tr>
            <th scope="col" className="editor-line">Line</th>
            <th scope="col">{first}</th>
            <th scope="col">{second}</th>
          </tr>
        </thead>
        <tbody>
          {differences.map(({ line, mine, other }, index) => (
            <tr key={index}>
              <th scope="row" className="editor-line">{line}</th>
              <LineCell text={mine} />
              <LineCell text={other} />
            </tr>
          ))}
          {more > 0 && (
            <tr className="editor-more">
              <td colSpan={3}>and {many(more, 'more line')}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function LineCell({ text }: { text: string | null }) {
  return <td className={`${text === null ? 'editor-missing' : 'mono'} editor-diff`}>{text ?? '(this line is not here)'}</td>
}
