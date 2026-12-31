import { dateText, formatNumber } from './cells.ts'
import type { AnalysisResult, Kind } from './engine.ts'
import { whole } from './text.ts'

const RAISED = '⁰¹²³⁴⁵⁶⁷⁸⁹'

/** Four digits, and × 10ⁿ for a very large or very small number. `decimals` is the user's choice, or -1. */
export function resultNumber(value: number | null, decimals = -1): string {
  if (value === null) return '–'
  if (decimals >= 0) return value.toFixed(decimals).replace(/^-(0\.?0*)$/, '$1')
  if (value === 0) return '0'
  const size = Math.abs(Number(value.toPrecision(4)))
  if (size < 1e5 && size >= 1e-4) return size >= 1e4 ? String(Math.round(value)) : value.toPrecision(4)
  const [digits, power] = value.toExponential(3).split('e')
  return `${digits} × 10${power.startsWith('-') ? '⁻' : ''}${[...power.slice(1)].map((digit) => RAISED[Number(digit)]).join('')}`
}

/** One X of a report */
export const resultX = (value: number, kind: Kind, decimals = -1) => (kind === 'date' ? dateText(value) : resultNumber(value, decimals))

/** A limit that the user chose, with the digits that were typed */
export const limitText = (value: number, kind: Kind) => (kind === 'date' ? dateText(value) : formatNumber(value))

/** “Slope (MPa/%)”, or “R²” without a unit */
export const withUnit = (name: string, unit: string) => (unit ? `${name} (${unit})` : name)

/** The two or three numbers of one dataset that matter most, as [name, value], for a small table. */
export function mainNumbers(result: AnalysisResult, place: number, decimals = -1): [string, string][] {
  const show = (value: number) => resultNumber(value, decimals)
  const rows = ((): [string, string | null | undefined][] => {
    switch (result.kind) {
      case 'statistics': {
        const { numbers, units } = result.datasets[place]
        return [[withUnit('Mean', units.y), numbers && show(numbers.mean)], [withUnit('SD', units.y), numbers && resultNumber(numbers.sd, decimals)]]
      }
      case 'line': {
        const { numbers, units } = result.datasets[place]
        return [[withUnit('Slope', units.slope), numbers && `${show(numbers.slope)} ± ${show(numbers.slope_se)}`], ['R²', numbers?.r2?.toFixed(4)]]
      }
      case 'area': {
        const { numbers, units } = result.datasets[place]
        return [[withUnit('Area', units.area), numbers && show(numbers.area)]]
      }
      case 'highest': {
        const { numbers, units } = result.datasets[place]
        return [[withUnit('Highest value', units.y), numbers && show(numbers.y)]]
      }
    }
  })()
  const { numbers } = result.datasets[place]
  return [...rows, ['Points', numbers && whole(numbers.count)] as const].map(([name, value]) => [name, value ?? '–'])
}
