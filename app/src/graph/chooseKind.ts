import type { GraphChanges } from '../shared/engine.ts'
import type { KindChoice } from '../shared/graph/editor.ts'

/** Changes to another type of graph, with the columns that the engine chose for it. */
export function chooseKind(choice: KindChoice, change: (changes: GraphChanges) => void) {
  if (!choice.graph) return
  const { table: _, ...settings } = choice.graph
  change(settings)
}
