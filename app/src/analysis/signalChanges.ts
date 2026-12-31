import type { Dataset, FoundPeak, SignalSettings } from '../shared/engine.ts'

/** The nearest measured X */
const nearestX = ({ points: { x } }: Dataset, wanted: number) => x.reduce((best, at) => (Math.abs(at - wanted) < Math.abs(best - wanted) ? at : best), x[0])

/** The settings with one more peak at the measured point next to `x`, or null if there is a peak already. */
export function withPeak({ added, removed }: SignalSettings, dataset: Dataset, peaks: FoundPeak[], x: number): { at: number; changes: Partial<SignalSettings> } | null {
  const at = nearestX(dataset, x)
  if (peaks.some((peak) => peak.at === at)) return null
  const left = removed.filter((place) => place.curve !== dataset.key || place.x !== at)
  return { at, changes: left.length < removed.length ? { removed: left } : { added: [...added, { curve: dataset.key, x: at }] } }
}

/** The settings without this peak, also if both InkScope and the user found it */
export const withoutPeak = ({ added, removed }: SignalSettings, curve: string, peak: FoundPeak): Partial<SignalSettings> => ({
  ...(peak.added === null ? {} : { added: added.filter((place) => place.curve !== curve || place.x !== peak.added) }),
  ...(peak.found ? { removed: [...removed, { curve, x: peak.at }] } : {}),
})

/** The baseline with one more point, or without the point that is nearer than `reach`. */
export function withKnot({ knots }: SignalSettings, curve: string, x: number, y: number, reach: number): Partial<SignalSettings> {
  const near = knots.find((knot) => knot.curve === curve && Math.abs(knot.x - x) < reach)
  return { knots: near ? knots.filter((knot) => knot !== near) : [...knots, { curve, x, y }].toSorted((a, b) => a.x - b.x) }
}
