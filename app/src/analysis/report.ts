import { createContext, useContext } from 'react'
import type { Analysis, AnalysisChanges, AnalysisResult, AnalysisSettings, CellPlace, Dataset, FoundPeak, Project, Table } from '../shared/engine.ts'

/** A point of the report that the user clicked: the key of its dataset and its row ID */
export interface ChosenPoint {
  /** The graph in which it was clicked */
  chart: string
  dataset: string
  row: number
  /** It is a found peak, and not a single point. */
  peak?: boolean
  /** It is the mark of two groups. `row` is the place of the pair. */
  pair?: boolean
}

/** What a click on the first graph of peaks does */
export type ClickMode = 'look' | 'peak' | 'baseline'

/** What every part of a report can use. */
export interface Report {
  project: Project
  table: Table
  analysis: Analysis
  settings: AnalysisSettings
  /** Null until the engine has answered, and if `problem` says why it cannot */
  result: AnalysisResult | null
  problem: string
  busy: boolean
  change: (changes: AnalysisChanges) => void
  /** The dataset that the sentence and some graphs are about */
  place: number
  pickDataset: (place: number) => void
  point: ChosenPoint | null
  pickPoint: (point: ChosenPoint | null) => void
  askExclude: (dataset: Dataset, row: number) => void
  /** Adds a peak, or a point of the baseline, at this place of the chosen dataset. */
  addPeak: (x: number) => void
  removePeak: (peak: FoundPeak) => void
  flipKnot: (x: number, y: number, reach: number) => void
  mode: ClickMode
  setMode: (mode: ClickMode) => void
  /** The IDs of the curves that the user hides in the graphs */
  hidden: ReadonlySet<string>
  flipHidden: (id: string) => void
  putBack: (cells: CellPlace[]) => void
  /** Shows a section of the report, also if it is folded. */
  goTo: (section: string) => void
  /** Opens the data below the report at this row. */
  showRow: (column: string, row: number) => void
}

export const ReportContext = createContext<Report | null>(null)

export function useReport(): Report {
  const report = useContext(ReportContext)
  if (!report) throw new Error('This part is used outside a report.')
  return report
}

const COLORS = ['var(--data-1)', 'var(--data-2)', 'var(--data-3)', 'var(--data-4)', 'var(--data-5)']

/** Five datasets have their own color. All others are gray, because more colors cannot be told apart. */
export const datasetColor = (place: number) => COLORS[place] ?? 'var(--data-rest)'

/** In a comparison of two factors, the color shows the second factor. Otherwise each dataset has its own. */
export const placeColor = (result: AnalysisResult | null, place: number) => datasetColor(result?.kind === 'compare' && result.compare.levels[1].length ? place % result.compare.levels[1].length : place)

/** “B · Stress”, or the name of a group */
export const datasetName = (dataset: Dataset) => (dataset.key.startsWith('=') ? dataset.name : `${dataset.letter} · ${dataset.name}`)
