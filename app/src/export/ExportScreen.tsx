import type { Project } from '../shared/engine.ts'

export function ExportScreen({ project }: { project: Project }) {
  return <p>{project.name}</p>
}
