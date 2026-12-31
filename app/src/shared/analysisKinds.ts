import type { AnalysisKind, AnalysisSettings, Table } from './engine.ts'
import type { IconName } from './Icon.tsx'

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
]

export const analysisInfo = (kind: AnalysisKind) => ANALYSIS_KINDS.find((item) => item.kind === kind)!

/** Settings for a new analysis: all rows, unless `chosen` says something else. */
export const newAnalysis = (kind: AnalysisKind, chosen: Pick<AnalysisSettings, 'table' | 'ys'> & Partial<AnalysisSettings>): AnalysisSettings => ({
  x: '', group: '', range: 'all', start: 0, end: 1, percent: false, gap: 'stop', decimals: -1, ...chosen, kind,
})

/** More curves than this make a first report hard to read. The user can add the others. */
const FIRST_COLUMNS = 8

/** A new analysis of a sheet: of these columns, or else of its Y columns with numbers. Null if there is nothing to calculate. */
export function firstAnalysis(kind: AnalysisKind, table: Table, chosen: string[] = []): AnalysisSettings | null {
  const numbers = table.columns.filter((column) => column.kind === 'number')
  const wanted = [numbers.filter((column) => chosen.includes(column.id)), numbers.filter((column) => column.role === 'Y'), numbers].find((columns) => columns.length)
  return wanted ? newAnalysis(kind, { table: table.id, ys: wanted.slice(0, FIRST_COLUMNS).map((column) => column.id) }) : null
}
