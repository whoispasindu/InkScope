import { valueWithError } from './analysisText.ts'
import type { CurveSettings, FittedParameter } from './engine.ts'

const RAISED = '⁰¹²³⁴⁵⁶'
const PEAK = { y0: 'Level beside the peak', A: 'Height', xc: 'Center', w: 'Width at half height' }

interface CurveWords {
  /** In the settings */
  name: string
  /** Inside a sentence */
  inText: string
  equation: string
  /** What each parameter means */
  parameters: Record<string, string>
}

const COMMON: Record<Exclude<CurveSettings['function'], 'polynomial' | 'own'>, CurveWords> = {
  gaussian: { name: 'Gaussian peak', inText: 'Gaussian peak', equation: 'y = y0 + A · exp(−4 ln2 (x − xc)² / w²)', parameters: PEAK },
  lorentzian: { name: 'Lorentzian peak', inText: 'Lorentzian peak', equation: 'y = y0 + A / (1 + 4 (x − xc)² / w²)', parameters: PEAK },
  decay: { name: 'Exponential decay', inText: 'exponential decay', equation: 'y = y0 + A · exp(−x / t)', parameters: { y0: 'Level at the end', A: 'Height at x = 0', t: 'Time constant' } },
  rise: { name: 'Exponential rise', inText: 'exponential rise', equation: 'y = A · (1 − exp(−k·x))', parameters: { A: 'Highest level', k: 'Rate' } },
  power: { name: 'Power law', inText: 'power law', equation: 'y = a · x^b', parameters: { a: 'Value at x = 1', b: 'Exponent' } },
}

const powerOf = (power: number) => `x${power > 1 ? RAISED[power] : ''}`

function polynomial(order: number): CurveWords {
  const powers = Array.from({ length: order + 1 }, (_, power) => power)
  return {
    name: 'Polynomial', inText: `polynomial of order ${order}`,
    equation: `y = ${powers.map((power) => `b${power}${power ? `·${powerOf(power)}` : ''}`).join(' + ')}`,
    parameters: Object.fromEntries(powers.map((power) => [`b${power}`, power ? `Factor of ${powerOf(power)}` : 'Value at x = 0'])),
  }
}

/** The name and the equation of a curve, and what its parameters mean */
export function curveWords({ function: chosen, order, equation }: CurveSettings): CurveWords {
  if (chosen === 'polynomial') return polynomial(order)
  if (chosen === 'own') return { name: 'Your equation', inText: 'own equation', equation: `y = ${equation.replace(/^\s*y\s*=/, '').trim()}`, parameters: {} }
  return COMMON[chosen]
}

export const CURVE_CHOICES = (['gaussian', 'lorentzian', 'decay', 'rise', 'power', 'polynomial', 'own'] as const).map((id) => [id, curveWords({ function: id, order: 3, equation: '', weights: 'same', parameters: [] }).name] as const)

/** “A = 238.9 ± 2.7 V, k = 5 (fixed)” */
export const parameterList = (parameters: FittedParameter[], decimals = -1) =>
  parameters
    .filter((one) => one.state !== 'calculated')
    .map(({ name, unit, value, se, state }) => `${name} = ${valueWithError(value, se, decimals)}${unit && ` ${unit}`}${state === 'fixed' ? ' (fixed)' : ''}`)
    .join(', ')
