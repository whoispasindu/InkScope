import type { CurveStyle, GraphSettings } from '../../shared/engine.ts'

/** One typographic point in millimetres. */
export const PT = 0.3528

/** Fixed print colors for figures, used in both light and dark mode. */
export const INK = '#111111'
export const GRID = '#dfe2e7'

export const DASH_MM: Record<CurveStyle['dash'], readonly number[]> = {
  solid: [],
  dashed: [2.4, 1.4],
  dotted: [0.5, 1.1],
}

export const DASH_SVG: Record<CurveStyle['dash'], string | undefined> = {
  solid: undefined,
  dashed: '2.4 1.4',
  dotted: '0.5 1.1',
}

const FONT_STACK: Record<GraphSettings['page']['font'], string> = {
  Arial: 'Arial, "Liberation Sans", Helvetica, sans-serif',
  'Times New Roman': '"Times New Roman", "Liberation Serif", Times, serif',
}

/** Rounds a millimetre value to two decimal places and avoids -0. */
export function round2(value: number): number {
  return Math.round(value * 100) / 100 || 0
}

export function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value))
}

/** Full CSS font list for a figure font name. */
export function fontFamily(font: string): string {
  if (font === 'Arial' || font === 'Times New Roman') return FONT_STACK[font]
  return font
}

