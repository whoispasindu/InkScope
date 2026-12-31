import { fontFamily } from './units.ts'

const REFERENCE_PX = 100
const FALLBACK_CHAR_RATIO = 0.56

let measureContext: CanvasRenderingContext2D | null | undefined

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (measureContext !== undefined) return measureContext
  if (typeof document === 'undefined') {
    measureContext = null
    return null
  }
  measureContext = document.createElement('canvas').getContext('2d')
  return measureContext
}

/** Width of text in millimetres. Falls back to an estimate when running without a browser document. */
export function textWidth(text: string, size: number, font: string): number {
  if (!text || size <= 0) return 0
  const ctx = getMeasureContext()
  if (!ctx) return text.length * size * FALLBACK_CHAR_RATIO
  ctx.font = `${REFERENCE_PX}px ${fontFamily(font)}`
  return (ctx.measureText(text).width / REFERENCE_PX) * size
}
