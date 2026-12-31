import type { CurveStyle } from '../engine.ts'
import { round2 } from './units.ts'

export type SymbolShape = CurveStyle['shape']

/** Relative polygon corners (multiplied by radius) for non-circular symbols. */
export const SYMBOL_VERTICES: Record<Exclude<SymbolShape, 'circle'>, readonly (readonly [number, number])[]> = {
  square: [
    [-0.89, -0.89],
    [0.89, -0.89],
    [0.89, 0.89],
    [-0.89, 0.89],
  ],
  triangle: [
    [0, -1.2],
    [1.1, 0.8],
    [-1.1, 0.8],
  ],
  down: [
    [0, 1.2],
    [1.1, -0.8],
    [-1.1, -0.8],
  ],
  diamond: [
    [0, -1.3],
    [1.15, 0],
    [0, 1.3],
    [-1.15, 0],
  ],
}

/** An excluded point is an open gray circle, with a cross that reaches this far out of it. */
export const EXCLUDED_COLOR = '#7c8594'
export const EXCLUDED_CROSS = 1.45

/** SVG path of one marker centred at (x, y) with radius r in millimetres. */
export function symbolPath(shape: SymbolShape, x: number, y: number, r: number): string {
  if (shape === 'circle') {
    const rad = round2(r)
    const span = round2(2 * r)
    const back = round2(-2 * r)
    return `M${round2(x - r)} ${round2(y)}a${rad} ${rad} 0 1 0 ${span} 0a${rad} ${rad} 0 1 0 ${back} 0z`
  }
  const corners = SYMBOL_VERTICES[shape]
  let path = ''
  for (let i = 0; i < corners.length; i++) {
    const [ox, oy] = corners[i]
    path += `${i === 0 ? 'M' : 'L'}${round2(x + ox * r)} ${round2(y + oy * r)}`
  }
  return `${path}z`
}
