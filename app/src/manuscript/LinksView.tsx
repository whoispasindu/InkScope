import { useApp } from '../shared/app.ts'
import type { Project } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import type { Paper, PaperNumber } from '../shared/manuscript/paperEngine.ts'
import { ReportSection } from '../shared/report/ReportSection.tsx'
import type { Sections } from '../shared/report/useSections.ts'
import { many } from '../shared/text.ts'
import { useCopyText } from '../shared/useCopyText.ts'
import { PaperPicture } from './PaperPicture.tsx'
import { clock, commandOf, figureFile, includeLine, inPaper, paperChecks, withoutValue } from './paperWords.ts'
import { PlaceRow } from './PlaceRow.tsx'
import { placesOf } from './reviewState.ts'

interface LinksViewProps {
  project: Project
  paper: Paper
  sections: Sections
  /** The number that the settings show */
  chosen: PaperNumber | undefined
  onChoose: (number: PaperNumber) => void
}

/** Every linked number and graph, where it stands in the paper, and what to check */
export function LinksView({ project, paper, sections, chosen, onChoose }: LinksViewProps) {
  const { linkToPaper } = useApp()
  const { review } = paper
  const places = chosen ? placesOf(review, [chosen]) : []
  return (
    <>
      <PaperHead paper={paper} />
      {review.numbers.length === 0 && (
        <div className="paper-none">
          <Icon name="link" size={30} color="var(--icon-purple)" />
          <h2>No linked numbers yet</h2>
          <p>Choose a result from a report. You get a short name for it, and you write that name in your text instead of the number.</p>
          <button className="main" onClick={() => linkToPaper({})}><Icon name="plus" size={15} />Link your first number</button>
        </div>
      )}
      {review.numbers.length > 0 && <NumbersTable project={project} paper={paper} sections={sections} chosen={chosen} onChoose={onChoose} />}
      {review.figures.length > 0 && <LinkedGraphs project={project} paper={paper} sections={sections} />}
      {chosen && (
        <ReportSection id="places" title={`Where \\${chosen.name} is used`} sections={sections}>
          {places.map((place) => <PlaceRow key={place.key} place={place} show={(name) => <NumberInText name={name} paper={paper} marked={name === chosen.name} />} />)}
          {!places.length && !paper.problem && <p className="report-note">This number is not in the paper yet. Write {commandOf(chosen.name)} where you want it.</p>}
        </ReportSection>
      )}
      <Checks paper={paper} sections={sections} onChoose={onChoose} />
      {review.version > 0 && (
        <ReportSection id="file" title="The file that InkScope writes" sections={sections}>
          <pre className="paper-file" tabIndex={0}>{review.file_text}</pre>
        </ReportSection>
      )}
    </>
  )
}

/** A name that is not linked stays as the author wrote it. */
function NumberInText({ name, paper, marked }: { name: string; paper: Paper; marked: boolean }) {
  const number = paper.review.numbers.find((one) => one.name === name)
  const text = number ? inPaper(number, paper.review) : `\\${name}`
  return marked ? <mark>{text}</mark> : text
}

function PaperHead({ paper }: { paper: Paper }) {
  const { paperRead } = useApp()
  const { review } = paper
  const state = review.changed_files.length
    ? (['warn', 'You need to decide'] as const)
    : review.causes.length
      ? (['clock', `${many(review.causes.length, 'change')} to review`] as const)
      : withoutValue(review).length ? (['warn', 'Something has no value now'] as const) : review.numbers.length || review.figures.length ? (['okay', 'Up to date'] as const) : (['circle', 'Nothing linked yet'] as const)
  return (
    <section className="report-head" aria-label="About this paper">
      <div>
        <Icon name="manuscript" color="var(--icon-blue)" />
        <h2 className="cut">{paper.title || paper.main}</h2>
        {paper.title && <span>{paper.main}</span>}
        <span className="project-space" />
        <span className="report-follows"><Icon name={state[0]} size={15} />{state[1]}</span>
      </div>
      <div>
        <span>{paper.source === 'copy' ? `${paper.zip_name}, copied into this project` : 'A folder on this computer'}</span>
        {!paper.problem && paperRead && <span>{many(paper.files.length, 'text file')}, read at {clock(paperRead)}</span>}
        {review.version > 0 && <span>Version {review.version} is in the paper</span>}
      </div>
    </section>
  )
}

function NumbersTable({ project, paper, sections, chosen, onChoose }: LinksViewProps) {
  const { review } = paper
  const reportName = (id: string) => project.analyses.find((item) => item.id === id)?.name ?? ''
  return (
    <ReportSection id="numbers" title="Linked numbers" sections={sections}>
      <div className="report-table" tabIndex={0} role="region" aria-label="Linked numbers, table">
        <table className="result-table paper-table">
          <thead><tr><th scope="col">Name in LaTeX</th><th scope="col">What it is</th><th scope="col">In the paper</th><th scope="col">Now</th><th scope="col">Report</th><th scope="col">Places</th></tr></thead>
          <tbody>
            {review.numbers.map((number) => {
              const shown = inPaper(number, review)
              return (
                <tr key={number.id} className={number === chosen ? 'chosen' : undefined} onClick={() => onChoose(number)}>
                  <th scope="row"><button className="mono" aria-pressed={number === chosen}>\{number.name}</button></th>
                  <td>{number.what}</td>
                  <td>{shown}</td>
                  <td className={number.now === shown ? undefined : 'paper-waits'} title={number.problem || undefined}>{number.now || 'no value'}</td>
                  <td>{reportName(number.report)}</td>
                  <td className={number.places || paper.problem ? undefined : 'paper-unused'}>{paper.problem ? '–' : number.places || 'not used'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="report-note">{review.causes.length ? 'Yellow: your data gives another value now. The paper keeps the old one until you approve.' : review.numbers.some((number) => number.problem) ? 'Yellow: your data gives no value now. The paper keeps the old one.' : 'Every number in the paper is the same as in your data.'}</p>
    </ReportSection>
  )
}

function LinkedGraphs({ project, paper, sections }: { project: Project; paper: Paper; sections: Sections }) {
  const { showGraph, showFigure, changePaper, say } = useApp()
  const copyText = useCopyText()
  const { review } = paper
  const remove = async (id: string) => {
    if (await changePaper('remove_link', { link: id })) say('Link removed. The graph stays as it is.')
  }
  return (
    <ReportSection id="graphs" title="Linked graphs" sections={sections}>
      {review.figures.map((figure) => {
        const graph = project.graphs.find((item) => item.id === figure.figure)
        const name = graph?.name ?? project.figures.find((item) => item.id === figure.figure)?.name ?? figure.name
        return (
          <div key={figure.id} className="paper-graph">
            {figure.file ? <PaperPicture file={figure.file} label={`${name}, as it is in the paper`} /> : <div className="paper-picture empty">Not in the paper yet</div>}
            <div>
              <strong>{name}</strong>
              <span>{figure.file ? `${graph && !figure.causes.length ? `${graph.page.width} × ${graph.page.height} mm, PDF. ` : ''}This is the picture in the paper, from version ${review.version}.` : 'It goes into the paper with the next approval.'}</span>
              <span className="mono">{figureFile(figure.name)}</span>
              {!paper.problem && <span>{figure.places.length ? figure.places.map((place) => `${place.file}, line ${place.line}`).join(' and ') : 'Not used in the text yet'}</span>}
              {figure.file && figure.causes.length > 0 && <span className="paper-unused">The graph has changed since then.</span>}
              {figure.problem && <span className="paper-unused">{figure.problem}</span>}
              <div>
                <button className="box" onClick={() => copyText(includeLine(figure.name))}><Icon name="copy" size={15} />Copy for LaTeX</button>
                <button className="box" onClick={() => (graph ? showGraph : showFigure)(figure.figure)}>Open the {graph ? 'graph' : 'page'}</button>
                <button className="box" onClick={() => void remove(figure.id)}>Remove this link</button>
              </div>
            </div>
          </div>
        )
      })}
    </ReportSection>
  )
}

function Checks({ paper, sections, onChoose }: { paper: Paper; sections: Sections; onChoose: (number: PaperNumber) => void }) {
  const { changePaper, say, writing } = useApp()
  const copyText = useCopyText()
  const write = async () => {
    if (!(await changePaper('write_paper_files', {}))) return
    writing?.pdf.soon()
    say('The files are written.')
  }
  const checks = paperChecks(paper)
  if (!checks.length) return null
  return (
    <ReportSection id="checks" title="Check the paper" sections={sections}>
      <ul className="paper-checks">
        {checks.map(({ good, text, more, action }) => (
          <li key={`${text} ${more}`}>
            <Icon name={good ? 'okay' : 'warn'} color={good ? 'var(--icon-table)' : 'var(--text-warn)'} />
            <span>{text}<small>{more}</small></span>
            {action === 'write' && <button className="box" onClick={() => void write()}>Write them again</button>}
            {typeof action === 'object' && ('copy' in action ? <button className="box" onClick={() => copyText(action.copy)}>Copy {action.copy.length < 24 ? <span className="mono">{action.copy}</span> : 'the line'}</button> : <button className="box" onClick={() => onChoose(action.show)}>Show it</button>)}
          </li>
        ))}
      </ul>
    </ReportSection>
  )
}
