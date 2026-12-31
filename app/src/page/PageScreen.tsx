import type { Project } from '../shared/engine.ts'

export function PageScreen({ project }: { project: Project }) {
  return <p>{project.name}</p>
}
