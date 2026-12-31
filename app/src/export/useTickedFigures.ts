import { useRef } from 'react'
import { askEngine, EngineProblem, type DrawnFigure, type Project } from '../shared/engine.ts'
import { layoutPage, pageMarks, type FigureMarks, type PageLayout } from '../shared/figure/pageLayout.ts'
import { drawnPart } from '../shared/figure/useFigure.ts'
import { useAnswer } from '../shared/useAnswer.ts'

/** Drawn geometry, layout and marks for one figure, or the error sentence if drawing failed. */
export interface PreparedFigure {
  key: string
  figure: DrawnFigure | null
  layout: PageLayout | null
  marks: FigureMarks | null
  problem: string
}

/** Draws every requested figure via the engine and computes its layout and marks, reusing cached answers when unchanged. */
export function useTickedFigures(project: Project, ids: readonly string[], widths: Record<string, number>) {
  const entries = ids.map((id) => {
    const width = widths[id] ?? 0
    return { id, width, key: `${width} ${drawnPart(project, id)}` }
  })
  const key = entries.map((entry) => entry.key).join('\0')
  const cache = useRef(new Map<string, PreparedFigure>())

  const { value, busy } = useAnswer<Record<string, PreparedFigure>>(key, async (signal) => {
    const out: Record<string, PreparedFigure> = {}
    for (const entry of entries) {
      const hit = cache.current.get(entry.key)
      if (hit) {
        out[entry.id] = hit
        continue
      }
      try {
        const figure = await askEngine('draw_figure', { figure: entry.id, width: entry.width }, { signal })
        const layout = layoutPage(figure)
        const marks = pageMarks(figure, layout)
        const prepared: PreparedFigure = { key: entry.key, figure, layout, marks, problem: '' }
        out[entry.id] = prepared
      } catch (error) {
        if (signal.aborted || (error instanceof EngineProblem && error.cancelled)) throw error
        out[entry.id] = {
          key: entry.key,
          figure: null,
          layout: null,
          marks: null,
          problem: error instanceof Error ? error.message : String(error),
        }
      }
    }
    cache.current = new Map(Object.values(out).filter((item) => item.figure).map((item) => [item.key, item]))
    return out
  })

  const prepared = value ?? {}
  /** False while a figure is drawn again, and if it cannot be drawn. */
  const isFresh = (id: string) => Boolean(prepared[id]?.marks) && entries.some((entry) => entry.id === id && entry.key === prepared[id].key)
  return { prepared, busy, isFresh }
}

export type TickedFigures = ReturnType<typeof useTickedFigures>
