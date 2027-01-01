import type { Project } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import type { Paper, PaperVersion } from '../shared/manuscript/paperEngine.ts'
import { ReportSection } from '../shared/report/ReportSection.tsx'
import type { Sections } from '../shared/report/useSections.ts'
import { day } from '../shared/text.ts'
import { PaperPicture } from './PaperPicture.tsx'
import { clock, versionSummary, versionTitle } from './paperWords.ts'

interface VersionsViewProps {
  project: Project
  paper: Paper
  sections: Sections
  chosen: PaperVersion | undefined
  onChoose: (version: PaperVersion) => void
  onGoBack: () => void
}

/** Every approved version, and the numbers and figures inside the chosen one */
export function VersionsView({ project, paper, sections, chosen, onChoose, onGoBack }: VersionsViewProps) {
  const { review } = paper
  if (!chosen) {
    return (
      <div className="paper-none">
        <Icon name="clock" size={32} color="var(--icon-folder)" />
        <h2>No versions yet</h2>
        <p>The first version is made when you link your first number or graph.</p>
      </div>
    )
  }
  const now = review.versions.at(-1)!
  const isNow = chosen.number === now.number
  const nameOf = (id: string) => [...project.graphs, ...project.figures].find((item) => item.id === id)?.name ?? ''
  return (
    <>
      <ReportSection id="list" title="Versions of the numbers in this paper" sections={sections}>
        <div className="paper-versions">
          {[...review.versions].reverse().map((version) => (
            <button key={version.number} className={version === now ? 'now' : undefined} aria-pressed={version === chosen} onClick={() => onChoose(version)}>
              <span className="paper-version-number">{version.number}</span>
              <span><strong>{versionTitle(version)}</strong><small>{versionSummary(version)}</small></span>
              <small>{day(version.saved)}, {clock(new Date(version.saved))}{version === now && <b>In the paper</b>}</small>
            </button>
          ))}
        </div>
      </ReportSection>
      <ReportSection id="inside" title={`Version ${chosen.number}${isNow ? ', in the paper now' : ''}`} sections={sections}>
        <div className="paper-inside">
          {review.figures.some((figure) => chosen.figures[figure.id]) && (
            <div>{review.figures.map((figure) => chosen.figures[figure.id] && <PaperPicture key={figure.id} file={chosen.figures[figure.id]} label={`${nameOf(figure.figure)}, in version ${chosen.number}`} />)}</div>
          )}
          <div className="report-table" tabIndex={0} role="region" aria-label="Numbers in this version">
            <table className="result-table paper-table">
              <thead><tr><th scope="col">Name in LaTeX</th><th scope="col">This version</th><th scope="col">In the paper</th></tr></thead>
              <tbody>
                {review.numbers.map((number) => {
                  const text = chosen.numbers[number.id] ?? '–'
                  const other = text !== (number.old || '–')
                  return <tr key={number.id} className={other ? 'still paper-waits' : 'still'}><th scope="row"><span className="mono">\{number.name}</span></th><td>{text}</td><td>{number.old || '–'}</td></tr>
                })}
              </tbody>
            </table>
          </div>
        </div>
        <div className="paper-back">
          <span>{isNow ? 'This is the version in the paper. Choose an older one to compare it or to go back.' : 'Yellow: different from the paper now.'}</span>
          <button className="box" disabled={isNow || review.changed_files.length > 0} onClick={onGoBack}><Icon name="undo" size={16} />Go back to this version</button>
        </div>
      </ReportSection>
    </>
  )
}
