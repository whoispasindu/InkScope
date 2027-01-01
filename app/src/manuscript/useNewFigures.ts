import { useRef } from 'react'
import { EngineProblem, type Project } from '../shared/engine.ts'
import { useTickedFigures } from '../shared/figure/useTickedFigures.ts'
import { askPaper } from '../shared/manuscript/paperEngine.ts'
import { useAnswer } from '../shared/useAnswer.ts'

export interface NewFigure {
  key: string
  /** Of the picture in the project, for the approval. Empty if it cannot be drawn; `problem` says why */
  file: string
  /** Of its file in the paper, without “.pdf” */
  name: string
  picture: string
  problem: string
}

const NO_WIDTHS = {}

/** Draws these graphs and pages for the paper, as they are now. An approval needs the pictures that the author saw. */
export function useNewFigures(project: Project, ids: readonly string[]) {
  const { prepared, isFresh } = useTickedFigures(project, ids, NO_WIDTHS)
  const cache = useRef(new Map<string, NewFigure>())
  const ready = ids.every((id) => isFresh(id) || prepared[id]?.problem)
  const key = ready ? JSON.stringify(ids.map((id) => [id, prepared[id].key])) : ''
  const { value, busy } = useAnswer<Record<string, NewFigure>>(key, async (signal) => {
    const made: Record<string, NewFigure> = {}
    for (const id of key ? ids : []) {
      const { key: drawn, marks, problem } = prepared[id]
      const known = cache.current.get(drawn)
      if (known) {
        made[id] = known
        continue
      }
      try {
        made[id] = marks ? { key: drawn, ...(await askPaper('draw_paper_figure', { figure: id, marks }, signal)), problem: '' } : { key: drawn, file: '', name: '', picture: '', problem }
      } catch (error) {
        if (error instanceof EngineProblem && error.cancelled) throw error
        made[id] = { key: drawn, file: '', name: '', picture: '', problem: error instanceof Error ? error.message : String(error) }
      }
      if (made[id].file) cache.current.set(drawn, made[id])
    }
    return made
  })
  return { figures: value ?? {}, busy: ids.length > 0 && (!ready || busy) }
}
