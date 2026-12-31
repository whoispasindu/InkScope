import type { GraphSettings } from '../../shared/engine.ts'

type Connect = GraphSettings['connect']
type Pen = Pick<CanvasRenderingContext2D, 'moveTo' | 'lineTo' | 'bezierCurveTo'>

function slope(xs: readonly number[], ys: readonly number[], i: number): number {
  const dx = xs[i + 1] - xs[i]
  return dx === 0 ? 0 : (ys[i + 1] - ys[i]) / dx
}

/** The direction of a smooth line in a point. The harmonic mean keeps it between its neighbours. */
function bend(before: number, after: number): number {
  return before * after <= 0 ? 0 : (2 * before * after) / (before + after)
}

/** Draws straight, smooth or step lines through every point, from the first to the last. */
export function traceCurve(pen: Pen, xs: readonly number[], ys: readonly number[], connect: Connect): void {
  if (!xs.length) return
  pen.moveTo(xs[0], ys[0])
  lineOn(pen, xs, ys, connect, false)
}

/** Closes an area: along the first line, and back along the second one. */
export function traceArea(pen: Pen, a: { xs: number[]; ys: number[] }, b: { xs: number[]; ys: number[] }, connect: Connect): void {
  if (!a.xs.length || !b.xs.length) return
  traceCurve(pen, a.xs, a.ys, connect)
  const [xs, ys] = [b.xs.toReversed(), b.ys.toReversed()]
  pen.lineTo(xs[0], ys[0])
  lineOn(pen, xs, ys, connect, true)
  pen.lineTo(a.xs[0], a.ys[0])
}

function lineOn(pen: Pen, xs: readonly number[], ys: readonly number[], connect: Connect, backwards: boolean): void {
  let direction = connect === 'smooth' && xs.length > 1 ? slope(xs, ys, 0) : 0
  for (let i = 1; i < xs.length; i++) {
    if (connect === 'smooth') {
      const here = slope(xs, ys, i - 1)
      const next = i + 1 < xs.length ? bend(here, slope(xs, ys, i)) : here
      const third = (xs[i] - xs[i - 1]) / 3
      pen.bezierCurveTo(xs[i - 1] + third, ys[i - 1] + third * direction, xs[i] - third, ys[i] - third * next, xs[i], ys[i])
      direction = next
      continue
    }
    if (connect === 'step') pen.lineTo(backwards ? xs[i - 1] : xs[i], backwards ? ys[i] : ys[i - 1])
    pen.lineTo(xs[i], ys[i])
  }
}
