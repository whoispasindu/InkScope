import { createContext, useContext } from 'react'
import type { ChosenFile, Project } from './engine.ts'

export type ScreenName = 'start' | 'import' | 'worksheet'

/** What every screen can use from the app around it. */
export interface AppState {
  /** The open project, or null */
  project: Project | null
  setProject: (project: Project | null) => void
  show: (screen: ScreenName) => void
  /** The ID of the sheet that was open last, so it is open again after an import or a visit to another screen */
  openSheet: string | null
  setOpenSheet: (id: string | null) => void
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
}

export const AppContext = createContext<AppState | null>(null)

export function useApp(): AppState {
  const app = useContext(AppContext)
  if (!app) throw new Error('This part is used outside the app.')
  return app
}
