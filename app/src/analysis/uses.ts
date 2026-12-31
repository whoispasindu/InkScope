import type { AnalysisKind } from '../shared/engine.ts'

interface GraphUse {
  /** In the menu, and the title of the window */
  title: string
  text: string
  add: string
  has: string
  /** What a new graph shows */
  made: string
}

/** How a graph can show each kind of report. Other kinds have nothing to draw. */
export const GRAPH_USES: Partial<Record<AnalysisKind, GraphUse>> = {
  line: { title: 'Show the line in a graph', text: 'The line follows this report. The caption of the graph gets the equation.', add: 'Add the line', has: 'Has this line. Open it', made: 'The points and the line' },
  curve: { title: 'Show the curve in a graph', text: 'The curve follows this report. The caption of the graph gets the equation.', add: 'Add the curve', has: 'Has this curve. Open it', made: 'The points and the curve' },
  peaks: { title: 'Show the peaks in a graph', text: 'The position of each peak stands beside it, and follows this report. Fitted peaks also add their sum.', add: 'Add the peaks', has: 'Has these peaks. Open it', made: 'The curve and its peaks' },
  smooth: { title: 'Show the new curve in a graph', text: 'The new curve follows this report. The caption says how it was made.', add: 'Add the new curve', has: 'Has this curve. Open it', made: 'The measured and the new curve' },
}

export const sheetUse = (kind: AnalysisKind) => (kind === 'peaks' ? 'Make a sheet from the peaks' : kind === 'smooth' ? 'Make a sheet with the new curve' : 'Make a sheet from the results')
