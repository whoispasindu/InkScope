import type { Project } from '../shared/engine.ts'

/** The name with a number if another graph already has it. */
export function freeName(name: string, project: Project): string {
  const taken = new Set(project.graphs.map((graph) => graph.name.toLowerCase()))
  let free = name
  for (let i = 2; taken.has(free.toLowerCase()); i++) free = `${name} ${i}`
  return free
}
