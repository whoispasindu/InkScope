import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnalysisScreen } from './analysis/AnalysisScreen.tsx'
import { ImportScreen } from './import/ImportScreen.tsx'
import { ExportScreen } from './export/ExportScreen.tsx'
import { GraphScreen } from './graph/GraphScreen.tsx'
import { NewGraphScreen } from './graph/NewGraphScreen.tsx'
import { PageScreen } from './page/PageScreen.tsx'
import { openWriting } from './manuscript/editor/openWriting.ts'
import { ManuscriptScreen } from './manuscript/ManuscriptScreen.tsx'
import { LibraryScreen } from './library/LibraryScreen.tsx'
import { AppContext, EMPTY_REVIEW, type AppState, type NewGraph, type PaperView, type ScreenName } from './shared/app.ts'
import { askApp, askEngine, EngineProblem, type AnalysisSettings, type ChosenFile, type Project } from './shared/engine.ts'
import { askLibrary } from './shared/library/libraryEngine.ts'
import { FIRST_VIEW, isReferenceFile, type LibraryStart } from './shared/library/libraryView.ts'
import { saveTextsFirst } from './shared/library/paperEntries.ts'
import { useLibrary } from './shared/library/useLibrary.ts'
import { askPaper } from './shared/manuscript/paperEngine.ts'
import { usePaper } from './shared/manuscript/usePaper.ts'
import { useWriting } from './shared/manuscript/useWriting.ts'
import type { Selection } from './shared/sheet/sheet.ts'
import { analysisInfo } from './shared/analysisKinds.ts'
import { freeName } from './shared/freeName.ts'
import { newFigure } from './shared/newFigure.ts'
import { StartScreen } from './start/StartScreen.tsx'
import { WorksheetScreen } from './worksheet/WorksheetScreen.tsx'

interface Message {
  text: string
  action?: { text: string; run: () => void }
}

/** Keeps the open project, the current screen and the short message at the bottom. */
export default function App() {
  const [project, setProject] = useState<Project | null>(null)
  const [screen, show] = useState<ScreenName>('start')
  const [files, setFiles] = useState<ChosenFile[]>([])
  const [openSheet, setOpenSheet] = useState<string | null>(null)
  const [selections, setSelections] = useState<Record<string, Selection>>({})
  const [openGraph, setOpenGraph] = useState<string | null>(null)
  const [openFigure, setOpenFigure] = useState<string | null>(null)
  const [openAnalysis, setOpenAnalysis] = useState<string | null>(null)
  const [exporting, setExporting] = useState<string | null>(null)
  const [newGraph, setNewGraph] = useState<NewGraph | null>(null)
  const [paperView, setPaperView] = useState<PaperView>('write')
  const [review, setReview] = useState(EMPTY_REVIEW)
  const [linking, setLinking] = useState<AppState['linking']>(null)
  const { paper, paperRead, paperProblem, paperBusy, readPaper } = usePaper(project)
  const writing = useWriting(project)
  const { library, libraryProblem, libraryBusy, readLibrary } = useLibrary(project, writing, screen, setProject)
  const [libraryView, setLibraryView] = useState(FIRST_VIEW)
  const [libraryStart, setLibraryStart] = useState<LibraryStart | null>(null)
  const [waiting, setWaiting] = useState(0)
  const [saveFailed, setSaveFailed] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)
  const timer = useRef(0)
  // A message about one project makes no sense in the next one.
  const [lastProject, setLastProject] = useState(project?.id)
  if (lastProject !== project?.id) {
    setLastProject(project?.id)
    setMessage(null)
    setPaperView('write')
    setReview(EMPTY_REVIEW)
    setLinking(null)
    setLibraryView(FIRST_VIEW)
    setLibraryStart(null)
  }

  const say = useCallback((text: string, action?: Message['action']) => {
    window.clearTimeout(timer.current)
    setMessage({ text, action })
    timer.current = window.setTimeout(() => setMessage(null), Math.max(action ? 7000 : 3800, text.length * 60))
  }, [])

  const attempt = useCallback(
    async <T,>(work: () => Promise<T>) => {
      try {
        return await work()
      } catch (error) {
        if (!(error instanceof EngineProblem && error.cancelled)) say(error instanceof Error ? error.message : String(error))
        return undefined
      }
    },
    [say],
  )

  /** Runs one change. The window does not close before the last one is done. */
  const lastChange = useRef<Promise<unknown>>(Promise.resolve())
  const waitFor = useCallback(
    async <T,>(work: () => Promise<T>) => {
      setWaiting((now) => now + 1)
      const answer = attempt(work)
      lastChange.current = answer
      await answer
      setWaiting((now) => now - 1)
      return answer
    },
    [attempt],
  )

  const change = useCallback<AppState['change']>(
    async (operation, values) => {
      const answer = await waitFor(() => askEngine(operation, values))
      if (answer) setProject(answer.project)
      if (answer?.note) say(answer.note)
      return answer
    },
    [waitFor, say],
  )
  const changePaper = useCallback<AppState['changePaper']>(
    async (operation, values) => {
      const answer = await waitFor(() => askPaper(operation, values))
      if (answer) setProject(answer.project)
      readPaper() // Also after a failure, because then the files are often not the same any more.
      return answer
    },
    [waitFor, readPaper],
  )
  const changeLibrary = useCallback<AppState['changeLibrary']>(
    async (operation, values) => {
      const answer = await waitFor(async () => {
        if (writing) await saveTextsFirst(writing.texts)
        return askLibrary(operation, values)
      })
      if (answer) setProject(answer.project) // The editor then reads the files again.
      if (answer?.note) say(answer.note)
      if (answer?.wrote.length) readPaper()
      readLibrary()
      return answer
    },
    [waitFor, readLibrary, readPaper, say, writing],
  )
  const showLibrary = useCallback((start?: LibraryStart) => {
    setLibraryStart(start ?? null)
    show('library')
  }, [])
  const libraryStarted = useCallback(() => setLibraryStart(null), [])
  const paperCursor = useCallback(() => (writing ? openWriting(writing).editor.place() : null), [writing])
  const showPaper = useCallback((view: PaperView) => {
    setPaperView(view)
    show('manuscript')
  }, [])
  const openPaperFile = useCallback<AppState['openPaperFile']>(
    (file, line) => {
      if (!writing) return
      const { editor, layout } = openWriting(writing)
      if (layout.now().show === 'pdf') layout.change({ show: 'both' })
      editor.open(file, line)
      showPaper('write')
    },
    [writing, showPaper],
  )
  const linkToPaper = useCallback<AppState['linkToPaper']>((start) => {
    setLinking(start)
    if (start) show('manuscript')
  }, [])
  const makeGraph = useCallback((start: NewGraph) => {
    setNewGraph(start)
    show('new graph')
  }, [])
  const showGraph = useCallback((id: string) => {
    setOpenGraph(id)
    show('graph')
  }, [])
  const showFigure = useCallback((id: string) => {
    setOpenFigure(id)
    show('page')
  }, [])
  const showAnalysis = useCallback((id: string) => {
    setOpenAnalysis(id)
    show('analysis')
  }, [])
  const exportFigure = useCallback((id: string) => {
    setExporting(id)
    show('export')
  }, [])
  const makeFigure = useCallback(async () => {
    const made = project && (await change('add_figure', newFigure(project)))
    if (made) showFigure(made.figure)
  }, [project, change, showFigure])
  const makeAnalysis = useCallback(
    async (settings: AnalysisSettings) => {
      const name = freeName(analysisInfo(settings.kind).name, project?.analyses ?? [])
      const made = await change('add_analysis', { name, analysis: settings })
      if (made) showAnalysis(made.analysis)
    },
    [project, change, showAnalysis],
  )
  /** If the step belongs to another page, a message says so, because nothing changes on this one. */
  const goBack = useCallback(
    async (way: 'undo' | 'redo') => {
      await writing?.texts.save() // One step back can also change the text of the paper.
      const answer = await change(way, {})
      readLibrary()
      if (!answer) return
      if (!answer.note) setMessage(null) // “Undo brings it back” is no longer true.
      const word = way === 'undo' ? 'Undone' : 'Done again'
      const graph = answer.project.graphs.find((item) => item.id === answer.graph)
      const figure = answer.project.figures.find((item) => item.id === answer.figure)
      const analysis = answer.project.analyses.find((item) => item.id === answer.analysis)
      const table = answer.project.tables.find((item) => item.id === answer.table)
      if (graph) {
        setOpenGraph(graph.id)
        if (screen !== 'graph') say(`${word} in the graph “${graph.name}”.`, { text: 'Show', run: () => show('graph') })
      }
      if (figure) {
        setOpenFigure(figure.id)
        if (screen !== 'page') say(`${word} on the page “${figure.name}”.`, { text: 'Show', run: () => show('page') })
      }
      if (analysis) {
        setOpenAnalysis(analysis.id)
        if (screen !== 'analysis') say(`${word} in the report “${analysis.name}”.`, { text: 'Show', run: () => show('analysis') })
      }
      if (table) {
        setOpenSheet(table.id)
        if (screen !== 'worksheet') say(`${word} in the sheet “${table.name}”.`, { text: 'Show', run: () => show('worksheet') })
      }
      if (!answer.note && screen !== 'library' && answer.project.library.stamp !== project?.library.stamp) say(`${word} in the library.`, { text: 'Show', run: () => show('library') })
    },
    [change, project, readLibrary, say, screen, writing],
  )
  const undo = useCallback(() => goBack('undo'), [goBack])
  const redo = useCallback(() => goBack('redo'), [goBack])

  /** New files join the ones that already wait. */
  const addFiles = useCallback((added: ChosenFile[] | undefined) => {
    if (!added?.length) return
    const references = added.find((file) => isReferenceFile(file.name))
    if (references && project) return showLibrary({ file: references })
    setFiles((now) => [...now, ...added.filter((file) => !now.some((other) => other.id === file.id))])
    show('import')
  }, [project, showLibrary])
  const chooseFiles = useCallback(async () => addFiles(await attempt(() => askApp('chooseFiles'))), [addFiles, attempt])

  useEffect(() => {
    const over = (event: DragEvent) => event.preventDefault()
    const drop = (event: DragEvent) => {
      event.preventDefault()
      const dropped = [...(event.dataTransfer?.files ?? [])]
      if (dropped.length) void attempt(() => askApp('dropFiles', dropped)).then(addFiles)
    }
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [addFiles, attempt])

  useEffect(
    () =>
      window.inkscope.onEngineEvent((news) => {
        if (news.event === 'stopped') return say('The calculation engine stopped. Close InkScope and start it again. Your saved data is safe.')
        if (news.event === 'not_saved') say(`Your last changes are not saved yet. ${news.message}`)
        setSaveFailed(news.event === 'not_saved')
        setProject((now) => now && { ...now, saved: news.event === 'saved' })
      }),
    [say],
  )

  const texts = writing?.texts
  useEffect(
    () =>
      window.inkscope.onLeaving(async () => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur() // A field, such as a private note, saves when it loses the focus.
        await lastChange.current
        window.inkscope.hasLeft(texts ? await texts.leave() : 'saved')
      }),
    [texts],
  )
  useEffect(() => () => void (writing && openWriting(writing).submission.stop()), [writing])
  // On the start screen, the user can open another project.
  useEffect(() => {
    if (screen === 'start') void texts?.leave()
  }, [screen, texts])

  const state = useMemo<AppState>(
    () => ({
      project, setProject, screen, show, openSheet, setOpenSheet, selections, setSelections, openGraph, showGraph, openFigure, showFigure, makeFigure, openAnalysis, showAnalysis, makeAnalysis, exporting, exportFigure, newGraph, makeGraph,
      paper, paperRead, paperProblem, paperBusy, readPaper, paperView, showPaper, writing, openPaperFile, review, setReview, linking, linkToPaper, changePaper,
      library, libraryProblem, libraryBusy, readLibrary, changeLibrary, libraryView, setLibraryView, libraryStart, showLibrary, libraryStarted, paperCursor,
      saveFailed, files, setFiles, chooseFiles, say, attempt, change, waiting, undo, redo,
    }),
    [project, screen, openSheet, selections, openGraph, showGraph, openFigure, showFigure, makeFigure, openAnalysis, showAnalysis, makeAnalysis, exporting, exportFigure, newGraph, makeGraph, paper, paperRead, paperProblem, paperBusy, readPaper, paperView, showPaper, writing, openPaperFile, review, linking, linkToPaper, changePaper, library, libraryProblem, libraryBusy, readLibrary, changeLibrary, libraryView, libraryStart, showLibrary, libraryStarted, paperCursor, saveFailed, files, chooseFiles, say, attempt, change, waiting, undo, redo],
  )
  return (
    <AppContext value={state}>
      {screen === 'start' && <StartScreen />}
      {screen === 'import' && <ImportScreen />}
      {(screen === 'worksheet' || (screen === 'analysis' && !project?.tables.length)) && project && <WorksheetScreen key={project.id} project={project} />}
      {(screen === 'graph' || (screen === 'page' && !project?.figures.length)) && project && <GraphScreen key={project.id} project={project} />}
      {screen === 'new graph' && project && newGraph && <NewGraphScreen key={JSON.stringify(newGraph)} project={project} start={newGraph} />}
      {screen === 'page' && project && project.figures.length > 0 && <PageScreen key={project.id} project={project} />}
      {screen === 'analysis' && project && project.tables.length > 0 && <AnalysisScreen key={project.id} project={project} />}
      {screen === 'manuscript' && project && <ManuscriptScreen key={project.id} project={project} />}
      {screen === 'library' && project && <LibraryScreen key={project.id} project={project} />}
      {screen === 'export' && project && <ExportScreen key={project.id} project={project} />}
      <div className="toast" role="status">
        {message && (
          <div>
            {message.text}
            {message.action && (
              <button
                onClick={() => {
                  setMessage(null)
                  message.action?.run()
                }}
              >
                {message.action.text}
              </button>
            )}
          </div>
        )}
      </div>
    </AppContext>
  )
}
