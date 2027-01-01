import { resultNumber } from '../shared/analysisText.ts'
import { dateText } from '../shared/cells.ts'
import type { Kind } from '../shared/engine.ts'

/** Where an axis of a small graph begins and ends, and its numbers */
export interface Axis {
  low: number
  high: number
  step: number
  ticks: { at: number; text: string }[]
}

const SECOND = 1e6 // Dates are microseconds.
const DAY = 86_400 * SECOND
const DATE_STEPS = [1, 5, 15, 30, 60, 300, 900, 1800, 3600, 10_800, 21_600, 43_200].map((seconds) => seconds * SECOND).concat([1, 2, 7, 14].map((days) => days * DAY))

/** 1, 2 or 5 with zeros, and at least `rough` */
export function niceStep(rough: number): number {
  const unit = 10 ** Math.floor(Math.log10(rough))
  const part = rough / unit
  return (part <= 1 ? 1 : part <= 2 ? 2 : part <= 5 ? 5 : 10) * unit
}

function tickText(value: number): string {
  const clean = Number(value.toPrecision(10))
  const size = Math.abs(clean)
  return size && (size >= 1e6 || size < 1e-4) ? resultNumber(clean).replace(/\.?0+(?= ×)/, '') : String(clean)
}

/** An axis with round numbers around all values. */
export function numberAxis(least: number, most: number, count: number): Axis {
  let [low, high] = [least, most]
  if (low === high) [low, high] = low ? [low - Math.abs(low) / 2, high + Math.abs(high) / 2] : [0, 1]
  const step = niceStep((high - low) / count)
  const first = Math.floor(low / step + 1e-9)
  const last = Math.ceil(high / step - 1e-9)
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step)
  return { low: first * step, high: last * step, step, ticks: ticks.map((at) => ({ at, text: tickText(at) })) }
}

/** An axis for dates. It begins and ends with the data, because a date is not a round number. */
export function dateAxis(least: number, most: number, count: number): Axis {
  const [low, high] = least === most ? [least - DAY, most + DAY] : [least, most]
  const rough = (high - low) / count
  const step = DATE_STEPS.find((item) => item >= rough)
  const places: number[] = []
  if (step) for (let at = Math.ceil(low / step) * step; at <= high; at += step) places.push(at)
  else {
    // Months and years are not equally long, so the calendar decides.
    const months = [1, 3, 6, 12, 24, 60, 120, 240, 600, 1200].find((item) => item * 30.4 * DAY >= rough) ?? 12_000
    const start = new Date(low / 1000)
    for (let month = Math.ceil((start.getUTCFullYear() * 12 + start.getUTCMonth()) / months) * months; ; month += months) {
      const at = new Date(0).setUTCFullYear(Math.floor(month / 12), month % 12, 1) * 1000
      if (at > high) break
      if (at >= low) places.push(at)
    }
  }
  return { low, high, step: rough, ticks: places.map((at) => ({ at, text: dateText(at) })) }
}

export const makeAxis = (kind: Kind, least: number, most: number, count: number) => (kind === 'date' ? dateAxis(least, most, count) : numberAxis(least, most, count))

/** Rounds a dragged limit, because 12.4 is easier to read than 12.3981. `parts` says how fine, for each step of the axis. */
export function roundToAxis(value: number, axis: Axis, kind: Kind, parts = 20): number {
  const unit = kind === 'date' ? (axis.high - axis.low > 7 * DAY ? DAY : SECOND) : axis.step / parts
  return Number((Math.round(value / unit) * unit).toPrecision(kind === 'date' ? 16 : 6))
}
