import { firstAnalysis } from './analysisKinds.ts'
import { useApp } from './app.ts'
import type { AnalysisKind, Table } from './engine.ts'

/** Makes a report of a sheet: of the columns in `chosen`, or else of its first Y columns. */
export function useStartAnalysis() {
  const { makeAnalysis, say } = useApp()
  return (kind: AnalysisKind, table: Table, chosen?: string[]) => {
    const settings = firstAnalysis(kind, table, chosen)
    if (settings) void makeAnalysis(settings)
    else say(`“${table.name}” has no columns with numbers.`)
  }
}
