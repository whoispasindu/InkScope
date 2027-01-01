import { firstAnalysis } from './analysisKinds.ts'
import { useApp } from './app.ts'
import type { AnalysisKind, Table } from './engine.ts'
import { firstComparison } from './firstComparison.ts'

/** Makes a report of a sheet: of the columns in `chosen`, or else of its first Y columns. */
export function useStartAnalysis() {
  const { attempt, makeAnalysis, say } = useApp()
  return async (kind: AnalysisKind, table: Table, chosen?: string[], group?: string, second?: string) => {
    const settings = kind === 'compare' ? await attempt(() => firstComparison(table, chosen, group, second)) : firstAnalysis(kind, table, chosen)
    if (settings === undefined) return // The app has already said why.
    if (settings) void makeAnalysis(settings)
    else say(`“${table.name}” has no columns with numbers.`)
  }
}
