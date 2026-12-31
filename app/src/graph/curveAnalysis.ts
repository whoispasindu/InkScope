import { newAnalysis } from '../shared/analysisKinds.ts'
import type { AnalysisKind, AnalysisSettings, DrawnCurve, GraphSettings } from '../shared/engine.ts'

/** A part of X that was chosen in a graph */
export interface XPart {
  low: number
  high: number
}

/** An analysis of the visible curves of a graph, or of one of them. Groups always come together. */
export function curveAnalysis(kind: AnalysisKind, settings: GraphSettings, curve?: DrawnCurve | null, part?: XPart): AnalysisSettings {
  const { table, x, group, ys, styles } = settings
  const visible = ys.filter((y) => styles[y]?.show ?? true)
  const columns = curve ? [curve.column] : group ? ys.slice(0, 1) : visible.length ? visible : ys
  return newAnalysis(kind, { table, x, group, ys: columns, ...(part ? { range: 'x', start: part.low, end: part.high } : {}) })
}
