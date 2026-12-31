import type { FigureSettings, Project, Requests } from './engine.ts'
import { freeName } from './freeName.ts'

/** How many panels each layout has */
export const PANELS: Record<FigureSettings['layout'], number> = { two: 2, stack: 2, top: 3, three: 3, four: 4, six: 6 }

/** A new page with the graphs of the project, in the smallest layout that has room for them. */
export function newFigure(project: Project): Requests['add_figure'][0] {
  const graphs = project.graphs.slice(0, 6).map((graph) => graph.id)
  const layout = graphs.length <= 2 ? 'two' : graphs.length === 3 ? 'top' : graphs.length === 4 ? 'four' : 'six'
  const number = project.figures.length + 1
  return {
    name: freeName(`Figure ${number}`, [...project.figures, ...project.graphs]),
    changes: { layout, panels: Array.from({ length: 6 }, (_, i) => ({ graph: graphs[i] ?? '', changes: {} })) },
  }
}
