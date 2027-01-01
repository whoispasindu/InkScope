import { createContext, useContext, type Dispatch, type SetStateAction } from 'react'
import type { AnalysisSettings, Changed, ChosenFile, GraphKind, Project, Requests } from './engine.ts'
import type { LibraryChange, LibraryRequests } from './library/libraryEngine.ts'
import type { LibraryStart, LibraryView } from './library/libraryView.ts'
import type { useLibrary } from './library/useLibrary.ts'
import type { PaperChange, PaperRequests } from './manuscript/paperEngine.ts'
import type { usePaper } from './manuscript/usePaper.ts'
import type { Writing } from './manuscript/useWriting.ts'
import type { Selection } from './sheet/sheet.ts'

export type ScreenName = 'start' | 'import' | 'worksheet' | 'graph' | 'new graph' | 'page' | 'analysis' | 'manuscript' | 'library' | 'export'

/** Where the page for a new graph starts. What is left out is suggested by the engine. */
export interface NewGraph {
  table: string
  ys?: string[]
  kind?: GraphKind
}

/** The views of the Manuscript tab */
export type PaperView = 'write' | 'links' | 'review' | 'versions' | 'submission'

/** What the user chose in a review that is not approved yet */
export interface ReviewDraft {
  /** The changes that wait for later */
  later: string[]
  /** The sentences that were read again */
  read: string[]
  note: string
}

export const EMPTY_REVIEW: ReviewDraft = { later: [], read: [], note: '' }

/** Requests that change the project and answer with the new one */
export type ProjectChange = { [K in keyof Requests]: Requests[K][1] extends Changed ? K : never }[keyof Requests]

/** What every screen can use from the app around it. */
export interface AppState extends ReturnType<typeof usePaper>, ReturnType<typeof useLibrary> {
  /** The open project, or null */
  project: Project | null
  setProject: (project: Project | null) => void
  screen: ScreenName
  show: (screen: ScreenName) => void
  /** The ID of the sheet that was open last, so it is open again after an import or a visit to another screen */
  openSheet: string | null
  setOpenSheet: (id: string | null) => void
  /** The selected cells of each sheet, by its ID. The worksheet and the data below a graph share them. */
  selections: Record<string, Selection>
  setSelections: Dispatch<SetStateAction<Record<string, Selection>>>
  /** The ID of the graph that was open last */
  openGraph: string | null
  showGraph: (id: string) => void
  /** The ID of the page with several graphs that was open last */
  openFigure: string | null
  showFigure: (id: string) => void
  /** The ID of the analysis that was open last */
  openAnalysis: string | null
  showAnalysis: (id: string) => void
  /** Saves a new analysis under a free name and shows its report. */
  makeAnalysis: (settings: AnalysisSettings) => Promise<void>
  /** Makes a new page with the graphs of the project and shows it. */
  makeFigure: () => Promise<void>
  /** The ID of the graph or the page that the export screen starts with */
  exporting: string | null
  exportFigure: (id: string) => void
  newGraph: NewGraph | null
  /** Shows the page where the type and the columns of a graph are chosen. */
  makeGraph: (start: NewGraph) => void
  paperView: PaperView
  /** Shows a view of the Manuscript tab. */
  showPaper: (view: PaperView) => void
  /** The texts and the PDF of the paper. Null without a paper */
  writing: Writing | null
  /** Opens a text file of the paper in the editor, at a line. */
  openPaperFile: (file: string, line?: number) => void
  review: ReviewDraft
  setReview: Dispatch<SetStateAction<ReviewDraft>>
  /** The report, graph or page that the window for a new link starts with. Null if the window is closed. */
  linking: { kind?: 'number' | 'graph'; report?: string; figure?: string } | null
  /** Shows the window for a new link on the Manuscript tab, or closes it. */
  linkToPaper: (start: AppState['linking']) => void
  /** The same as `change`, for the linked numbers and the files of the paper */
  changePaper: <K extends PaperChange>(operation: K, values: PaperRequests[K][0]) => Promise<PaperRequests[K][1] | undefined>
  /** The same as `change`, for the library and the citations. It saves the text of the paper first, and the editor reads it again after. */
  changeLibrary: <K extends LibraryChange>(operation: K, values: LibraryRequests[K][0]) => Promise<LibraryRequests[K][1] | undefined>
  /** What the Library tab shows. It stays while the user looks at another page. */
  libraryView: LibraryView
  setLibraryView: Dispatch<SetStateAction<LibraryView>>
  /** What the Library tab opens at once. Null if nothing waits */
  libraryStart: LibraryStart | null
  /** Shows the Library tab, and opens a window there if there is something to start. */
  showLibrary: (start?: LibraryStart) => void
  /** The library opened what was waiting. */
  libraryStarted: () => void
  /** Where the cursor of the paper editor is. Null without a paper */
  paperCursor: () => { file: string; at: number } | null
  /** True after the last changes could not be saved */
  saveFailed: boolean
  /** Files that wait on the import screen */
  files: ChosenFile[]
  setFiles: (files: ChosenFile[]) => void
  /** Shows the window for choosing files, then the import screen. Nothing happens if the user cancels. */
  chooseFiles: () => Promise<void>
  /** Shows a short message at the bottom, with an optional button such as Undo. */
  say: (message: string, action?: { text: string; run: () => void }) => void
  /** Runs something that can fail, and shows the reason. Returns undefined after a failure. */
  attempt: <T>(work: () => Promise<T>) => Promise<T | undefined>
  /** Sends a change of the project to the engine and shows the new project. Returns undefined after a failure. */
  change: <K extends ProjectChange>(operation: K, values: Requests[K][0]) => Promise<Requests[K][1] | undefined>
  /** Changes that are not answered yet */
  waiting: number
  undo: () => Promise<void>
  redo: () => Promise<void>
}

export const AppContext = createContext<AppState | null>(null)

export function useApp(): AppState {
  const app = useContext(AppContext)
  if (!app) throw new Error('This part is used outside the app.')
  return app
}
