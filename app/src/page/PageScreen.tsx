import { useApp } from '../shared/app.ts'
import type { Project } from '../shared/engine.ts'
import { PageFrame } from './PageFrame.tsx'

/** The screen for a page with several graphs. */
export function PageScreen({ project }: { project: Project }) {
  const { openFigure } = useApp()
  const figure = project.figures.find((item) => item.id === openFigure) ?? project.figures.at(-1)
  if (!figure) return null
  return <PageFrame key={figure.id} project={project} figure={figure} />
}
