import { useApp } from '../shared/app.ts'
import type { Project } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import type { Cause, Paper, Place } from '../shared/manuscript/paperEngine.ts'
import { ReportSection } from '../shared/report/ReportSection.tsx'
import type { Sections } from '../shared/report/useSections.ts'
import { useShowCell } from '../shared/sheet/useShowCell.ts'
import { joinWords, many } from '../shared/text.ts'
import { PaperPicture, Picture } from './PaperPicture.tsx'
import { withoutValue } from './paperWords.ts'
import { Change, PlaceRow } from './PlaceRow.tsx'
import { afterOf, DECIMALS, placesOf, readMark, type PickedChanges } from './reviewState.ts'
import type { NewFigure } from './useNewFigures.ts'

interface ReviewViewProps {
  project: Project
  paper: Paper
  sections: Sections
  changes: PickedChanges
  /** The changed graphs as they are now, by the ID of the graph */
  drawn: Record<string, NewFigure>
}

/** Everything that changes in the paper if the author approves: numbers, figures and sentences, old beside new */
export function ReviewView({ project, paper, sections, changes, drawn }: ReviewViewProps) {
  const { review: draft, setReview } = useApp()
  const { review } = paper
  const { picked, numbers, figures, places, again, tests } = changes
  if (!review.causes.length) {
    const good = !withoutValue(review).length
    return (
      <div className="paper-none">
        <Icon name={good ? 'okay' : 'warn'} size={34} color={good ? 'var(--icon-table)' : 'var(--text-warn)'} />
        <h2>{good ? 'The paper is up to date' : 'Nothing to approve'}</h2>
        <p>{good ? 'Every linked number and graph is the same as in your data.' : 'Something in the paper has no value in your data now. See “Check the paper” under Linked numbers.'} When you change a value, the effect on the paper appears here.</p>
      </div>
    )
  }
  const flip = (list: string[], item: string) => (list.includes(item) ? list.filter((other) => other !== item) : [...list, item])
  const show = (name: string) => {
    const number = review.numbers.find((one) => one.name === name)
    if (!number) return `\\${name}`
    const { text } = afterOf(number, picked)
    return text === number.old ? text || '–' : <Change from={number.old} to={text} />
  }
  const typed = review.typed.filter((one) => numbers.some((number) => number.id === one.link))
  const nameOf = (id: string) => [...project.graphs, ...project.figures].find((item) => item.id === id)?.name ?? ''
  return (
    <>
      <ReportSection id="why" title="What changed in your data" sections={sections}>
        {review.causes.map((cause) => (
          <CauseRow key={cause.id} cause={cause} paper={paper} project={project} on={picked.has(cause.id)} onFlip={() => setReview((now) => ({ ...now, later: flip(now.later, cause.id) }))} />
        ))}
        <p className="report-note">Everything that comes from one sheet goes into the paper together, so a number and its graph always agree.</p>
      </ReportSection>
      {again.length > 0 && (
        <section className="paper-again" data-section="read" aria-label="Read these sentences again">
          <header><Icon name="warn" />Read these sentences again</header>
          {tests.map((test) => (
            <p key={test.link}>
              {review.numbers.find((number) => number.id === test.link)?.what}: the test gave p {test.old} and gives p {test.now} now. With the usual limit of 0.05, the difference is {test.sure ? 'now' : 'no longer'} significant. InkScope does not change your words, so check that they are still true.
            </p>
          ))}
          {again.map((place) => <ReadAgain key={place.key} place={place} show={show} read={draft.read.includes(readMark(place, review))} onFlip={() => setReview((now) => ({ ...now, read: flip(now.read, readMark(place, review)) }))} />)}
        </section>
      )}
      {numbers.length > 0 && (
        <ReportSection id="values" title="Numbers that change" sections={sections}>
          <div className="report-table" tabIndex={0} role="region" aria-label="Numbers that change, table">
            <table className="result-table paper-table">
              <thead><tr><th scope="col">Name in LaTeX</th><th scope="col">What it is</th><th scope="col">In the paper</th><th scope="col">New</th><th scope="col">Difference</th><th scope="col">Places</th></tr></thead>
              <tbody>
                {numbers.map((number) => {
                  const after = afterOf(number, picked)
                  return (
                    <tr key={number.id} className="still">
                      <th scope="row"><span className="mono">\{number.name}</span></th>
                      <td>{number.what}</td>
                      <td>{number.old || '–'}</td>
                      <td className="paper-new">{after.text}</td>
                      <td>{after.difference || (!number.old ? 'new' : number.causes.every((cause) => cause === DECIMALS || !picked.has(cause)) ? 'decimals' : '–')}</td>
                      <td>{number.places || 'not used'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </ReportSection>
      )}
      {figures.length > 0 && (
        <ReportSection id="figure" title={figures.length === 1 ? 'Figure that changes' : 'Figures that change'} sections={sections}>
          {figures.map((figure) => (
            <div key={figure.id} className="paper-pair">
              <div>
                <strong>In the paper</strong>
                {figure.file ? <PaperPicture file={figure.file} label={`${nameOf(figure.figure)}, as it is in the paper`} /> : <div className="paper-picture empty">Not in the paper yet</div>}
              </div>
              <div>
                <strong className="paper-new">New</strong>
                {drawn[figure.figure]?.problem ? <div className="paper-picture empty">{drawn[figure.figure].problem}</div> : <Picture data={drawn[figure.figure]?.picture ?? ''} label={`${nameOf(figure.figure)}, new`} />}
              </div>
              <p>{nameOf(figure.figure)}{figure.places.length > 0 && `: ${figure.places.map((place) => `${place.file}, line ${place.line}`).join(' and ')}`}. Look at the axes too. An automatic axis can be longer or shorter than before.</p>
            </div>
          ))}
        </ReportSection>
      )}
      {(places.length > 0 || typed.length > 0) && (
        <ReportSection id="texts" title="Text that changes" sections={sections}>
          {places.map((place) => <PlaceRow key={place.key} place={place} show={show} />)}
          <p className="report-note">Only the linked numbers change. InkScope never changes your own words.</p>
          {typed.map((one) => (
            <p key={`${one.file} ${one.line} ${one.number}`} className="paper-typed"><Icon name="warn" /><span>{one.file}, line {one.line} has {one.number} typed by hand. InkScope cannot change it, so please change it yourself.</span></p>
          ))}
        </ReportSection>
      )}
    </>
  )
}

function CauseRow({ cause, paper, project, on, onFlip }: { cause: Cause; paper: Paper; project: Project; on: boolean; onFlip: () => void }) {
  const { showPaper } = useApp()
  const showCell = useShowCell()
  const isDecimals = cause.id === DECIMALS
  const sheet = project.tables.find((table) => table.id === cause.id)
  const numbers = paper.review.numbers.filter((number) => cause.numbers.includes(number.id))
  const effects = [...(numbers.length ? [many(numbers.length, 'number')] : []), ...(cause.figures.length ? [many(cause.figures.length, 'figure')] : [])]
  return (
    <div className="paper-cause">
      <button className="tick" role="checkbox" aria-checked={on} aria-label={`Include the changes from ${cause.name}`} onClick={onFlip}><Icon name="tick" size={13} /></button>
      <div>
        <strong>{cause.name}</strong>
        {cause.cells.map((cell) => <span key={cell.place}>, {cell.place}: <Change from={cell.old} to={cell.new} /></span>)}
        {isDecimals && cause.cells.length > 0 && ' decimals'}
        {cause.more > 0 && ` and ${many(cause.more, 'more change')}`}
        {cause.notes.map((note) => <span key={note} className="paper-cause-note">{note}</span>)}
        <small>Changes {joinWords(effects)}{numbers.length > 0 && !paper.problem && `, and ${many(placesOf(paper.review, numbers).length, 'place')} in the text`}</small>
      </div>
      {isDecimals ? <button className="box" onClick={() => showPaper('links')}>Show the numbers</button> : sheet && <button className="box" onClick={() => void showCell(sheet, cause.cells[0])}>Show in the sheet</button>}
    </div>
  )
}

function ReadAgain({ place, show, read, onFlip }: { place: Place; show: Parameters<typeof PlaceRow>[0]['show']; read: boolean; onFlip: () => void }) {
  return (
    <div className="paper-read">
      <PlaceRow place={place} show={show} />
      <label><button className="tick" role="checkbox" aria-checked={read} aria-label={`I read line ${place.line} of ${place.file}`} onClick={onFlip}><Icon name="tick" size={13} /></button>I read it</label>
    </div>
  )
}
