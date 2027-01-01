import type { Drawing, DrawnMarks } from '../engine.ts'

export interface MarkPlace {
  /** In millimetres on the page */
  left: number
  right: number
  y: number
  pair: DrawnMarks['pairs'][number]
}

interface Paper {
  plot: { top: number }
  fontSize: number
  x: (value: number) => number
  y: (value: number) => number
}

/** Where the line of each mark lies, above the data and never outside the axes. The legend keeps away from these places. */
export function markPlaces({ marks }: Drawing, { plot, fontSize, x, y }: Paper): MarkPlace[] {
  const rows = Math.max(-1, ...(marks?.pairs.map((pair) => pair.level ?? -1) ?? [])) + 1
  if (!marks || !rows || marks.top === null) return []
  const step = fontSize * 1.45
  const lowest = Math.max(y(marks.top) - 2.2, plot.top + fontSize + (rows - 1) * step)
  return marks.pairs.flatMap((pair) => {
    const { from, to, level } = pair
    if (level === null || from === null || to === null) return []
    return [{ left: x(Math.min(from, to)) + 0.4, right: x(Math.max(from, to)) - 0.4, y: lowest - level * step, pair }]
  })
}
