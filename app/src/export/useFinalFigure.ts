import { useState } from 'react'
import { askEngine, type FinalFigure } from '../shared/engine.ts'
import { useAnswer } from '../shared/useAnswer.ts'
import type { PreparedFigure } from '../shared/figure/useTickedFigures.ts'

/** The smallest resolution that is sharp on this screen at this zoom. */
export function previewDpi(zoom: number): 150 | 300 | 600 {
  const needed = zoom * 25.4 * window.devicePixelRatio
  return needed <= 150 ? 150 : needed <= 300 ? 300 : 600
}

/** The figure exactly as it will be saved. While it is drawn again, the last picture of the same figure stays. */
export function useFinalFigure(prepared: PreparedFigure | null, width: number, dpi: 150 | 300 | 600, transparent: boolean) {
  const ready = prepared?.figure && prepared.marks ? { key: prepared.key, id: prepared.figure.id, marks: prepared.marks } : null
  const { value, problem, busy } = useAnswer(ready ? `${ready.key} ${dpi} ${transparent}` : '', async (signal) =>
    ready && { ...ready, final: await askEngine('final_figure', { figure: ready.id, width, marks: ready.marks, dpi, transparent }, { signal }) },
  )
  const [last, setLast] = useState<{ id: string; key: string; final: FinalFigure } | null>(null)
  if (value && last?.final !== value.final) setLast(value)

  const shown = !problem && last && last.id === ready?.id ? last : null
  return {
    picture: shown?.final.picture ?? null,
    /** What the engine noticed while it drew the figure. Null if this is about an older drawing. */
    findings: shown?.key === ready?.key ? (shown?.final ?? null) : null,
    problem,
    busy: ready !== null && busy,
  }
}
