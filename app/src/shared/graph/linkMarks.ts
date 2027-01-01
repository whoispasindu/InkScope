import type { Analysis, GraphChanges } from '../engine.ts'

/** Shows the marks of this comparison in a graph with these reports. A graph has the marks of only one. Empty takes them away. */
export function linkMarks(fits: string[], analyses: Analysis[], comparison: string): GraphChanges {
  const others = fits.filter((id) => analyses.find((analysis) => analysis.id === id)?.kind !== 'compare')
  // Pairs that were chosen for another report mean nothing for this one.
  return { fits: comparison ? [...others, comparison] : others, marks: { show: 'auto', chosen: [] } }
}
