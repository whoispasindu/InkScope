import { useEffect, useState } from 'react'
import { EMPTY_REVIEW, useApp, type PaperView } from '../shared/app.ts'
import { askApp, type Project } from '../shared/engine.ts'
import { Icon } from '../shared/Icon.tsx'
import type { FoundPaper, Paper, PaperLayout } from '../shared/manuscript/paperEngine.ts'
import { ProjectFrame } from '../shared/project/ProjectFrame.tsx'
import { ReportOutline } from '../shared/report/ReportOutline.tsx'
import { ReportWarning } from '../shared/report/ReportWarning.tsx'
import { useSections } from '../shared/report/useSections.ts'
import { useOpenSheet } from '../shared/sheet/useOpenSheet.ts'
import { day, many } from '../shared/text.ts'
import { AskDialog } from './AskDialog.tsx'
import { ChangedFilesDialog } from './ChangedFilesDialog.tsx'
import { NewPaperDialog } from './editor/NewPaperDialog.tsx'
import { LinkDialog } from './LinkDialog.tsx'
import { LinkPaperDialog } from './LinkPaperDialog.tsx'
import { LinksView } from './LinksView.tsx'
import './manuscript.css'
import { OverleafDialog } from './OverleafDialog.tsx'
import { NumberPanel, ReviewPanel, VersionsPanel } from './PaperPanel.tsx'
import { clock, numbersAndFigures } from './paperWords.ts'
import { pickedChanges, type PickedChanges } from './reviewState.ts'
import { ReviewView } from './ReviewView.tsx'
import { StartPaper } from './StartPaper.tsx'
import { useNewFigures, type NewFigure } from './useNewFigures.ts'
import { VersionsView } from './VersionsView.tsx'

const VIEWS: readonly (readonly [PaperView, string])[] = [['links', 'Linked numbers'], ['review', 'Review changes'], ['versions', 'Versions']]
type OpenDialog = 'new' | 'overleaf' | 'changed' | 'back' | 'unlink' | null

/** The page for the LaTeX paper of the project: linked numbers, what changes in the paper, and its versions */
export function ManuscriptScreen({ project }: { project: Project }) {
  const app = useApp()
  const { attempt, say, setProject, readPaper, paperView: view, showPaper, paperProblem, changePaper, linking, linkToPaper, review: draft, setReview } = app
  const paper = project.paper.linked ? app.paper : null
  const openSheet = useOpenSheet()
  const [found, setFound] = useState<FoundPaper | null>(null)
  const [dialog, setDialog] = useState<OpenDialog>(null)
  const [pickedNumber, setPickedNumber] = useState('')
  const [pickedVersion, setPickedVersion] = useState(0)
  const sections = useSections(['file'])
  const changes = paper && pickedChanges(paper.review, draft)
  const isReview = view === 'review'
  const { figures: drawn, busy: drawing } = useNewFigures(project, isReview && changes ? changes.figures.map((figure) => figure.figure) : [])
  useEffect(() => {
    document.querySelector('.report-scroll')?.scrollTo(0, 0)
  }, [view])

  const link = async (what: FoundPaper, main: string) => {
    setFound(null)
    const before = paper
    const answer = await attempt(() => askApp('linkPaper', { source: what.source, folder: what.id, main }))
    if (!answer) return
    setProject(answer.project)
    readPaper()
    if (before?.source === 'copy' && what.source === 'copy') say(answer.changed.length ? `The newer text is here. ${many(answer.changed.length, 'file')} changed.` : 'This ZIP file has the same text as before.')
    else say(project.paper.numbers ? 'The paper is linked. Your linked numbers are still there.' : 'The paper is linked. Now link your first number.')
  }
  const choose = async (way: 'choosePaperFolder' | 'choosePaperZip') => {
    setDialog(null)
    const what = await attempt(() => askApp(way))
    if (!what) return
    // A newer copy of the same paper needs no question.
    const same = paper?.source === what.source && (what.source === 'copy' || paper.problem) && what.mains.some((item) => item.name === paper.main)
    if (same) await link(what, paper.main)
    else setFound(what)
  }
  const startPaper = async (title: string, layout: PaperLayout) => {
    setDialog(null)
    if (await changePaper('start_paper', { title, layout })) say('Your paper is ready. InkScope saves it while you write.')
  }
  const saveForOverleaf = async () => {
    const saved = await attempt(() => askApp('savePaperFiles'))
    if (saved) say(`The folder “generated” is saved in ${saved.folder}.`)
  }
  const unlink = async () => {
    if (await changePaper('unlink_paper', {})) say('The paper is not linked any more. Your files stay as they are.')
  }
  const goBack = async (number: number) => {
    const made = await changePaper('go_back_in_paper', { version: number })
    if (!made) return
    setPickedVersion(made.version)
    setReview(EMPTY_REVIEW)
    say(`The paper has the numbers of version ${number} again. Compile the paper to see them.`)
  }
  const approve = async () => {
    if (!paper || !changes) return
    const made = await changePaper('approve_paper', {
      causes: [...changes.picked], note: draft.note, seen: paper.review.seen,
      read: changes.again.filter((place) => !changes.unread.includes(place)).map((place) => place.key),
      figures: changes.figures.map((figure) => ({ link: figure.id, file: drawn[figure.figure].file })),
    })
    if (!made) return
    setReview(EMPTY_REVIEW)
    setPickedVersion(0)
    showPaper('links')
    say(`Version ${made.version} is in the paper now. Compile the paper to see it.`)
  }

  const review = paper?.review
  const number = review?.numbers.find((item) => item.id === pickedNumber) ?? review?.numbers[0]
  const version = review?.versions.find((item) => item.number === pickedVersion) ?? review?.versions.at(-1)
  const off = !paper
  const openOverleaf = { text: 'Save for Overleaf', off, run: () => setDialog('overleaf') }
  const panel = !paper || !changes ? null : isReview ? <ReviewPanel changes={changes} /> : view === 'versions' ? <VersionsPanel /> : number ? <NumberPanel key={number.id} project={project} paper={paper} number={number} /> : null
  return (
    <>
      <ProjectFrame
        project={project}
        onSheet={(id) => openSheet(project.tables.find((table) => table.id === id)!)}
        file={[openOverleaf]}
        menus={[{
          name: 'Manuscript',
          items: [
            { text: 'Link a number or graph', off, run: () => linkToPaper({}) },
            { text: 'Review changes', off, run: () => showPaper('review') },
            { text: 'Versions', off, run: () => showPaper('versions') },
            { text: 'Read the paper again', off, run: readPaper },
            { text: 'Unlink this paper', off: !project.paper.linked, run: () => setDialog('unlink') },
          ],
        }]}
        side={(done) => paper && changes && <ReportOutline name="On this page" parts={outlineOf(paper, changes, view)} goTo={sections.goTo} onPick={done} />}
        panelName="settings"
        panel={panel}
        status={<><span>{statusOf(project, paper)}</span><span className="project-space" /></>}
      >
        {paper && (
          <div className="report-toolbar">
            <div className="segments paper-views" role="group" aria-label="Show">
              {VIEWS.map(([id, text]) => (
                <button key={id} aria-pressed={id === view} onClick={() => showPaper(id)}>{text}{id === 'review' && paper.review.causes.length > 0 && <span className="paper-count">{paper.review.causes.length}</span>}</button>
              ))}
            </div>
            <button className="box" onClick={() => linkToPaper({})}><Icon name="plus" size={15} />Link a number or graph</button>
            <span className="project-space" />
            <button className="box" onClick={openOverleaf.run}><Icon name="save" size={16} />Save for Overleaf</button>
            <button className="tool" title="Read the paper again" aria-label="Read the paper again" onClick={readPaper}><Icon name="again" /></button>
          </div>
        )}
        {!project.paper.linked && <StartPaper problem={project.paper.problem} onNew={() => setDialog('new')} onFolder={() => void choose('choosePaperFolder')} onZip={() => void choose('choosePaperZip')} />}
        {project.paper.linked && (
          <div className="report-scroll" tabIndex={0} role="region" aria-label={VIEWS.find(([id]) => id === view)![1]} aria-busy={app.paperBusy}>
            <div className="report">
              {!paper && <p className="report-note" role="status">{paperProblem || 'Reading the paper…'}</p>}
              {paper?.problem && (
                <ReportWarning text={paper.problem}>
                  <button className="box" onClick={() => void choose(paper.source === 'copy' ? 'choosePaperZip' : 'choosePaperFolder')}>{paper.source === 'copy' ? 'Open a ZIP file' : 'Choose the folder'}</button>
                </ReportWarning>
              )}
              {review && review.changed_files.length > 0 && (
                <ReportWarning text={<><strong>{review.changed_files.map((changed) => `generated/${changed.file}`).join(', ')} {review.changed_files.length === 1 ? 'was' : 'were'} changed outside InkScope.</strong> Nothing was replaced. You cannot approve until you decide.</>}>
                  <button className="box" onClick={() => setDialog('changed')}>Compare and decide</button>
                </ReportWarning>
              )}
              {paper && view === 'links' && <LinksView project={project} paper={paper} sections={sections} chosen={number} onChoose={(item) => setPickedNumber(item.id)} />}
              {paper && changes && isReview && <ReviewView project={project} paper={paper} sections={sections} changes={changes} drawn={drawn} />}
              {paper && view === 'versions' && <VersionsView project={project} paper={paper} sections={sections} chosen={version} onChoose={(item) => setPickedVersion(item.number)} onGoBack={() => setDialog('back')} />}
            </div>
          </div>
        )}
        {paper && changes && isReview && paper.review.causes.length > 0 && (
          <ApproveBar
            paper={paper} changes={changes} drawn={drawn} drawing={drawing} busy={app.paperBusy || app.waiting > 0}
            onLater={() => {
              showPaper('links')
              say('Nothing changed in the paper. The changes wait here.')
            }}
            onApprove={() => void approve()}
          />
        )}
      </ProjectFrame>
      {found && <LinkPaperDialog found={found} before={paper?.main ?? ''} onLink={(main) => void link(found, main)} onClose={() => setFound(null)} />}
      {linking && paper && <LinkDialog project={project} paper={paper} start={linking} onClose={() => linkToPaper(null)} onLinked={(id) => {
        setPickedNumber(id)
        showPaper('links')
      }} />}
      {dialog === 'new' && <NewPaperDialog title={project.name} onStart={(title, layout) => void startPaper(title, layout)} onClose={() => setDialog(null)} />}
      {dialog === 'overleaf' && review && <OverleafDialog review={review} onSave={() => void saveForOverleaf()} onZip={() => void choose('choosePaperZip')} onClose={() => setDialog(null)} />}
      {dialog === 'changed' && review && <ChangedFilesDialog review={review} onClose={() => setDialog(null)} />}
      {dialog === 'unlink' && (
        <AskDialog title="Unlink this paper?" act="Unlink" onAct={() => void unlink()} onClose={() => setDialog(null)}>
          <p>Your files stay as they are, also the folder generated. InkScope does not write in it any more.</p>
          <p>Your linked numbers and their versions stay in this project. Link the paper again, and they are back.</p>
        </AskDialog>
      )}
      {dialog === 'back' && version && review && (
        <AskDialog title={`Go back to version ${version.number}?`} act="Go back" onAct={() => void goBack(version.number)} onClose={() => setDialog(null)}>
          <p>The paper gets the numbers and the figures of {day(version.saved).toLowerCase()}, {clock(new Date(version.saved))}. This makes version {review.version + 1}.</p>
          <p>Your data and your text stay as they are. Where the data is different from this version, the changes wait again under Review changes.</p>
        </AskDialog>
      )}
    </>
  )
}

function statusOf(project: Project, paper: Paper | null): string {
  if (!project.paper.linked) return 'No paper linked'
  const { numbers, figures } = project.paper
  const waits = paper?.review.causes.length ?? 0
  return [many(numbers, 'linked number'), ...(figures.length ? [many(figures.length, 'linked graph')] : []), ...(waits ? [`${many(waits, 'change')} to review`] : [])].join(', ')
}

/** The parts of the open view that are on the screen now */
function outlineOf({ review }: Paper, changes: PickedChanges, view: PaperView): { id: string; title: string }[] {
  const parts: [string, string, unknown][] =
    view === 'links'
      ? [['numbers', 'Linked numbers', review.numbers.length], ['graphs', 'Linked graphs', review.figures.length], ['places', 'Where it is used', review.numbers.length], ['checks', 'Check the paper', true], ['file', 'The file that InkScope writes', review.version]]
      : view === 'review'
        ? [['why', 'What changed in your data', review.causes.length], ['read', 'Read these sentences again', changes.again.length], ['values', 'Numbers that change', changes.numbers.length], ['figure', 'Figures that change', changes.figures.length], ['texts', 'Text that changes', changes.places.length]]
        : [['list', 'All versions', review.version], ['inside', 'The chosen version', review.version]]
  return parts.filter(([, , there]) => there).map(([id, title]) => ({ id, title }))
}

interface ApproveBarProps {
  paper: Paper
  changes: PickedChanges
  drawn: Record<string, NewFigure>
  drawing: boolean
  busy: boolean
  onLater: () => void
  onApprove: () => void
}

/** Says what an approval does, or what must happen first. */
function ApproveBar({ paper, changes, drawn, drawing, busy, onLater, onApprove }: ApproveBarProps) {
  const { picked, unread, numbers, figures, places } = changes
  const isOne = unread.length === 1
  const first = paper.problem
    ? 'InkScope must find your paper before it can write in it.'
    : paper.review.changed_files.length
      ? 'First decide what to do with the changed file.'
      : !picked.size
        ? 'Choose what goes into the paper.'
        : !numbers.length && !figures.length
          ? 'These changes alone change nothing in the paper. Choose the others too.'
          : unread.length
            ? `Read ${isOne ? 'one sentence' : `${unread.length} sentences`} again first, and tick ${isOne ? 'it' : 'them'}.`
            : drawing
              ? 'Drawing the new figures…'
              : figures.some((figure) => !drawn[figure.figure]?.file) ? 'A changed graph cannot be drawn now. Correct the graph first.' : ''
  const change = `${numbersAndFigures(numbers.length, figures.length)}${paper.review.numbers.length ? `, and ${many(places.length, 'place')} in the text,` : ''} will change.`
  return (
    <div className="paper-approve">
      <span role="status" className={first ? 'first' : undefined}>{first || change}</span>
      <button className="box big" onClick={onLater}>Later</button>
      <button className="main big" disabled={Boolean(first) || busy} onClick={onApprove}>Approve for the paper</button>
    </div>
  )
}
