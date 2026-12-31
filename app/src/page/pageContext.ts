import { createContext, useContext } from 'react'
import type { DrawnFigure, Project, SavedFigure } from '../shared/engine.ts'
import type { PageLayout } from '../shared/figure/pageLayout.ts'
import type { GraphEditor } from '../shared/graph/editor.ts'
import type { Zoom } from '../shared/stage/useZoom.ts'
import type { PageActions } from './usePageActions.ts'
import type { PageChoice, PageTool } from './usePageChoice.ts'

/** What the parts of the Page screen share */
export interface PageState extends PageActions, Omit<PageChoice, 'setTool' | 'setPlace'> {
  project: Project
  figure: SavedFigure
  /** The page as the engine draws it. Null until the first answer. */
  drawn: DrawnFigure | null
  layout: PageLayout | null
  problem: string
  busy: boolean
  /** In millimetres */
  size: { width: number; height: number }
  zoom: Zoom
  /** The settings of the chosen panel, or null if it is empty */
  editor: GraphEditor | null
  chooseTool: (tool: PageTool) => void
}

export const PageContext = createContext<PageState | null>(null)

export function usePage(): PageState {
  const state = useContext(PageContext)
  if (!state) throw new Error('This part is used outside a page.')
  return state
}
