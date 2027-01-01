import { createContext, useContext } from 'react'
import type { Zoom } from '../shared/stage/useZoom.ts'
import type { FigureDimensions } from './filesToMake.ts'
import type { ExportChoices } from './useExportChoices.ts'
import type { PreparedFigure } from '../shared/figure/useTickedFigures.ts'

/** What the parts of the Export screen share */
export interface ExportState {
  choices: ExportChoices
  /** The drawn figures. One that is not ticked or open is not here. */
  prepared: Record<string, PreparedFigure>
  /** The figure in the preview */
  open: PreparedFigure | null
  openSize: FigureDimensions
  zoom: Zoom
  pane: 'files' | 'figure'
  setPane: (pane: 'files' | 'figure') => void
  /** Changes each time the user should look at the file name */
  nameFocusKey: number
  dock: boolean
  toggleDock: () => void
  chooseFolder: () => void
}

export const ExportContext = createContext<ExportState | null>(null)

export function useExport(): ExportState {
  const state = useContext(ExportContext)
  if (!state) throw new Error('This part is used outside the Export screen.')
  return state
}
