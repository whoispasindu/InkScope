import { newAnalysis, NEW_COMPARE } from './analysisKinds.ts'
import { askEngine, type AnalysisSettings, type Column, type GroupQuestion, type Table } from './engine.ts'

/** More columns than this make a first comparison hard to read. */
const FIRST_COLUMNS = 8

const questionFor = (groups: number): GroupQuestion => (groups > 2 ? 'many' : groups === 2 ? 'two' : 'one')

/** A column and the other ones with the same unit and the same use, in the order of the sheet. They can be the groups of a comparison. */
export function columnsLike(table: Table, { unit, role }: Column): string[] {
  return table.columns.filter((column) => column.kind === 'number' && column.unit === unit && column.role === role).slice(0, FIRST_COLUMNS).map((column) => column.id)
}

/** A new comparison of a sheet: by a column with groups, or else one column against the others. It has a question, but never a test. Null without numbers */
export async function firstComparison(table: Table, chosen: string[] = [], group = '', second = ''): Promise<AnalysisSettings | null> {
  const numbers = table.columns.filter((column) => column.kind === 'number')
  const wanted = [numbers.filter((column) => chosen.includes(column.id)), numbers.filter((column) => column.role === 'Y'), numbers].find((columns) => columns.length)
  if (!wanted) return null
  // Several chosen columns are the groups themselves.
  const by = group || (chosen.length > 1 ? '' : (await askEngine('suggest_graph', { table: table.id })).groups.find((id) => id !== wanted[0].id)) || ''
  if (!by) {
    const ys = chosen.length > 1 ? wanted.map((column) => column.id) : columnsLike(table, wanted[0])
    return newAnalysis('compare', { table: table.id, ys, compare: { ...NEW_COMPARE, question: questionFor(ys.length) } })
  }
  if (second) return newAnalysis('compare', { table: table.id, ys: [wanted[0].id], group: by, compare: { ...NEW_COMPARE, question: 'factors', second } })
  const settings = newAnalysis('compare', { table: table.id, ys: [wanted[0].id], group: by })
  const found = await askEngine('run_analysis', { analysis: settings })
  return { ...settings, compare: { ...NEW_COMPARE, question: questionFor(found.kind === 'compare' ? found.compare.all.length : 0) } }
}
