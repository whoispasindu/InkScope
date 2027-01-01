import { dateText, formatNumber } from './cells.ts'
import { pNumber } from './compareWords.ts'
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
  return `${digits} × ${tenTo(Number(power))}`
}

const tenTo = (power: number) => `10${power < 0 ? '⁻' : ''}${[...String(Math.abs(power))].map((digit) => RAISED[Number(digit)]).join('')}`

/** As journals write it: the error has two digits, and the value stops at the same place. With `decimals`, both follow the choice of the user. */
export function valueWithError(value: number | null, error: number | null, decimals = -1): string {
  if (value === null || !error || decimals >= 0) return resultNumber(value, decimals) + (value !== null && error ? ` ± ${resultNumber(error, decimals)}` : '')
  const place = 1 - Math.floor(Math.log10(Number(error.toPrecision(2)))) // Digits after the point
  const size = Math.floor(Math.log10(Math.max(Math.abs(value), error)))
  if (size < -3 || size > 6) {
    const digits = Math.min(12, Math.max(0, place + size))
    return `(${(value / 10 ** size).toFixed(digits)} ± ${(error / 10 ** size).toFixed(digits)}) × ${tenTo(size)}`
  }
  const tidy = (number: number) => (place >= 0 ? number.toFixed(place) : String(Math.round(number / 10 ** -place) * 10 ** -place))
  return `${tidy(value)} ± ${tidy(error)}`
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
      case 'compare': {
        const { numbers, units } = result.datasets[place]
        const { test } = result.compare
        return [[withUnit('Mean', units.y), numbers && show(numbers.mean)], [withUnit('SD', units.y), numbers && resultNumber(numbers.sd, decimals)], ...(test ? [['p of the test', pNumber(test.p)] as [string, string]] : [])]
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
      case 'curve': {
        const { numbers, more } = result.datasets[place]
        const parameters = more?.parameters.filter((one) => one.state !== 'calculated') ?? []
        return [...parameters.map(({ name, unit, value, se }): [string, string] => [withUnit(name, unit), valueWithError(value, se, decimals)]), ['R²', numbers?.r2?.toFixed(5)]]
      }
      case 'peaks': {
        const { numbers, units } = result.datasets[place]
        return [['Peaks', numbers && whole(numbers.peaks)], [withUnit('Highest peak at', units.x), numbers && show(numbers.highest_x)], [withUnit('Its height', units.y), numbers && show(numbers.highest)]]
      }
      case 'smooth': {
        const { numbers, units } = result.datasets[place]
        return [[withUnit('Highest value', units.y), numbers && show(numbers.highest)], [withUnit('Noise removed', units.y), numbers?.noise === null ? null : numbers && show(numbers.noise)]]
      }
    }
  })()
  const { numbers } = result.datasets[place]
  return [...rows, ['Points', numbers && whole(numbers.count)] as const].map(([name, value]) => [name, value ?? '–'])
}
