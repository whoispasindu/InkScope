import { useMemo } from 'react'
import { askEngine, type Project } from '../engine.ts'
import { useAnswer } from '../useAnswer.ts'
import { layoutPage, pageMarks } from './pageLayout.ts'

/** Everything that a drawn page or a drawn graph depends on. Its name and its caption are not drawn. */
export function drawnPart(project: Project, id: string): string {
  const page = project.figures.find((item) => item.id === id)
  const { name: _, caption: __, ...settings } = page ?? { name: '', caption: '' }
  const used = page ? page.panels.map((panel) => panel.graph) : [id]
  const graphs = project.graphs.filter((graph) => used.includes(graph.id))
  const versions = project.tables.filter((table) => graphs.some((graph) => graph.table === table.id)).map((table) => [table.id, table.version])
  const fits = project.analyses.filter((analysis) => graphs.some((graph) => graph.fits.includes(analysis.id)))
  return JSON.stringify([id, settings, graphs, versions, fits])
}

/** A page, or a single graph, as the engine draws it, and where everything stands on the paper. A width of 0 keeps its own. */
export function useFigure(project: Project, id: string, width = 0) {
  const { value: figure, problem, busy } = useAnswer(`${width} ${drawnPart(project, id)}`, (signal) => askEngine('draw_figure', { figure: id, width }, { signal }))
  const layout = useMemo(() => figure && layoutPage(figure), [figure])
  const marks = useMemo(() => figure && layout && pageMarks(figure, layout), [figure, layout])
  return { figure, layout, marks, problem, busy }
}
