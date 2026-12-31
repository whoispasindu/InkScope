import type { Project } from '../shared/engine.ts'

/** Built in the next step. */
export function WorksheetScreen({ project }: { project: Project }) {
  return <p>{project.name}</p>
}
