import type { AnalysisKind, AnalysisSettings, CompareSettings, CurveSettings, SignalSettings, Table } from './engine.ts'
import type { IconName } from './iconPaths.ts'

export interface AnalysisInfo {
  kind: AnalysisKind
  name: string
  icon: IconName
  use: string
}

/** Every kind of analysis with its name and icon, in the order of the menus. */
export const ANALYSIS_KINDS: readonly AnalysisInfo[] = [
  { kind: 'statistics', name: 'Descriptive statistics', icon: 'statistics', use: 'Count, mean, spread, quartiles' },
  { kind: 'line', name: 'Linear fit', icon: 'lineFit', use: 'A straight line, with slope, errors and residuals' },
  { kind: 'area', name: 'Area under a curve', icon: 'areaUnder', use: 'With the total after each point' },
  { kind: 'highest', name: 'Highest value', icon: 'highest', use: 'The largest Y, with its X and its row' },
  { kind: 'curve', name: 'Curve fit', icon: 'curveFit', use: 'Peaks, exponential, power law, polynomial or your own equation' },
  { kind: 'peaks', name: 'Peaks', icon: 'peaks', use: 'Find and measure peaks, also with a baseline' },
  { kind: 'smooth', name: 'Smooth and baseline', icon: 'smoothCurve', use: 'A new curve with less noise or a flat bottom' },
  { kind: 'compare', name: 'Compare groups', icon: 'compare', use: 't-tests, ANOVA, rank tests, and which groups differ' },
]

export const analysisInfo = (kind: AnalysisKind) => ANALYSIS_KINDS.find((item) => item.kind === kind)!

/** These kinds are about the values alone, so they need no X. */
export const needsNoX = (kind: AnalysisKind) => kind === 'statistics' || kind === 'compare'

/** The kinds that one click in a graph starts */
export const GRAPH_ANALYSIS_KINDS = (['statistics', 'line', 'curve', 'peaks', 'area', 'highest'] as const).map(analysisInfo)

const NEW_CURVE: CurveSettings = { function: 'gaussian', order: 3, equation: 'y0 + A*exp(-x/t)', weights: 'same', parameters: [] }
const NO_SIGNAL: SignalSettings = { smoothing: 'none', width: 11, order: 2, baseline: 'none', stiffness: 6, knots: [], direction: 'up', least: 3, apart: null, shape: 'none', added: [], removed: [] }
/** Most measured curves have some noise and do not begin at zero. */
const CLEAN_SIGNAL: SignalSettings = { ...NO_SIGNAL, smoothing: 'polynomial', baseline: 'auto' }

export const NEW_COMPARE: CompareSettings = { question: 'two', test: '', groups: [], number: 0, second: '', side: 'two', squares: 2, pairs: 'all', control: '', cells: 'second_in_first', correction: 'holm' }

/** Settings for a new analysis: all rows, unless `chosen` says something else. */
export const newAnalysis = (kind: AnalysisKind, chosen: Pick<AnalysisSettings, 'table' | 'ys'> & Partial<AnalysisSettings>): AnalysisSettings => ({
  x: '', group: '', range: 'all', start: 0, end: 1, percent: false, gap: 'stop', decimals: -1, curve: NEW_CURVE, signal: kind === 'peaks' || kind === 'smooth' ? CLEAN_SIGNAL : NO_SIGNAL, compare: NEW_COMPARE, ...chosen, kind,
})

/** More curves than this make a first report hard to read. The user can add the others. */
const FIRST_COLUMNS = 8

/** A new analysis of a sheet: of these columns, or else of its Y columns with numbers. Null if there is nothing to calculate. */
export function firstAnalysis(kind: AnalysisKind, table: Table, chosen: string[] = []): AnalysisSettings | null {
  const numbers = table.columns.filter((column) => column.kind === 'number')
  const wanted = [numbers.filter((column) => chosen.includes(column.id)), numbers.filter((column) => column.role === 'Y'), numbers].find((columns) => columns.length)
  return wanted ? newAnalysis(kind, { table: table.id, ys: wanted.slice(0, FIRST_COLUMNS).map((column) => column.id) }) : null
}
