import { Icon } from '../../shared/Icon.tsx'
import type { PaperProblem } from './latexProblems.ts'

interface ProblemListProps {
  problems: PaperProblem[]
  /** The open file */
  file: string
  onFix: (problem: PaperProblem) => void
  onDownload: (name: string) => void
  onGo: (file: string, line: number) => void
}

/** The mistakes of LaTeX, in plain words and with a way to correct them */
export function ProblemList({ problems, file, onFix, onDownload, onGo }: ProblemListProps) {
  return (
    <section className="write-problems" aria-label="Problems" role="alert">
      {problems.map((problem, number) => {
        const { title, help, raw, place, fix, missing } = problem
        return (
          <div key={number}>
            <Icon name="problem" />
            <div>
              <strong>{title}</strong>
              <p>{help}</p>
              {raw && <pre className="mono">{raw}</pre>}
              <div>
                {missing && <button className="main" onClick={() => onDownload(missing)}>Download it…</button>}
                {fix && place && <button className="main" onClick={() => onFix(problem)}>Change it to {fix.to}</button>}
                {place && <button className="box" onClick={() => onGo(place.file, place.line)}>{place.file === file ? 'Line' : `${place.file}, line`} {place.line}</button>}
              </div>
            </div>
          </div>
        )
      })}
    </section>
  )
}
