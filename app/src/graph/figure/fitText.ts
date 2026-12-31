import { textWidth } from './measure.ts'

/** A short unit at the end, such as “ (MPa)” */
const UNIT = /\s\([^()]{1,14}\)$/

/** Shortens text to a width in millimetres with “…”. A unit at the end stays, because the numbers mean nothing without it. */
export function fitText(text: string, room: number, size: number, font: string): string {
  if (textWidth(text, size, font) <= room) return text
  const unit = UNIT.exec(text)?.[0] ?? ''
  const letters = [...text.slice(0, text.length - unit.length)]
  const cut = (count: number) => `${letters.slice(0, count).join('').replace(/[\^_]\{[^}]*$/, '').trimEnd()}…${unit}`
  let [fits, tooMany] = [0, letters.length]
  while (tooMany - fits > 1) {
    const middle = (fits + tooMany) >> 1
    if (textWidth(cut(middle), size, font) <= room) fits = middle
    else tooMany = middle
  }
  return cut(fits)
}
