import { askEngine, type Table } from '../shared/engine.ts'
import { useAnswer } from '../shared/useAnswer.ts'

/** The IDs of the columns that can hold groups, such as each material. Empty until the engine has answered. */
export function useGroupColumns(table: Table): string[] {
  const { value } = useAnswer(`${table.id} ${table.version}`, (signal) => askEngine('suggest_graph', { table: table.id }, { signal }).then((found) => found.groups, () => [] as string[]))
  return value ?? []
}
