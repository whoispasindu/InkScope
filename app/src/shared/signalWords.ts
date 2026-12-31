import type { SignalSettings } from './engine.ts'
import { many } from './text.ts'

export const SHAPE_NAMES = { none: '', gaussian: 'Gaussian', lorentzian: 'Lorentzian' } as const

/** How a new curve was made from the measured one, for a paper. `key` is the dataset. */
export function signalText({ smoothing, width, order, baseline, stiffness, knots }: SignalSettings, key: string): string {
  const smooth = { none: '', polynomial: `Savitzky–Golay, ${width} points, order ${order}`, mean: `moving average, ${width} points` }[smoothing]
  const base = { none: '', auto: `automatic (arPLS, stiffness ${stiffness})`, ends: 'a line between the ends', points: many(knots.filter((knot) => knot.curve === key).length, 'chosen point') }[baseline]
  return [smooth && `smoothing: ${smooth}`, base && `baseline: ${base}`].filter(Boolean).join('; ') || 'no smoothing and no baseline'
}
