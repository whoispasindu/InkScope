import { dateText } from '../../cells.ts'

/** The eight quick colors of the plot panel. The first six are the color-blind-safe set in `engine/inkscope/graph_records.py`. */
export const SWATCHES: readonly (readonly [string, string])[] = [
  ['Blue', '#2166d8'],
  ['Orange', '#dd7711'],
  ['Purple', '#4a1272'],
  ['Light blue', '#5599cc'],
  ['Brown', '#883300'],
  ['Black', '#111111'],
  ['Green', '#0b957c'],
  ['Gray', '#6b7280'],
]

/** Reads a typed number. Empty gives null; anything that is not a plain number gives 'wrong'. */
export function readNumber(text: string): number | null | 'wrong' {
  const clean = text.trim()
  if (!clean) return null
  const normalized = clean.replace(/\u2212/g, '-').replace(',', '.')
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(normalized)) return 'wrong'
  const value = Number(normalized)
  if (!Number.isFinite(value)) return 'wrong'
  return value === 0 ? 0 : value
}

/** A date in a text field, in whole seconds, so that `readDate` can read it again */
export const dateFieldText = (microseconds: number) => dateText(Math.floor(microseconds / 1e6) * 1e6)

/** Reads "2026-01-31" or "2026-01-31 14:30" (UTC) into microseconds since 1970. Empty gives null. */
export function readDate(text: string): number | null | 'wrong' {
  const clean = text.trim()
  if (!clean) return null
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(clean)
  if (!match) return 'wrong'
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = match[4] === undefined ? 0 : Number(match[4])
  const minute = match[5] === undefined ? 0 : Number(match[5])
  const second = match[6] === undefined ? 0 : Number(match[6])
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return 'wrong'
  const ms = Date.UTC(year, month - 1, day, hour, minute, second)
  const check = new Date(ms)
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute ||
    check.getUTCSeconds() !== second
  ) {
    return 'wrong'
  }
  return ms * 1000
}

/** Keeps a custom numeric value visible in a Select if it is not among the presets. */
export function withCurrentOption(
  options: readonly (readonly [string, string])[],
  current: number,
  format: (value: number) => string,
): readonly (readonly [string, string])[] {
  if (options.some(([value]) => Number(value) === current)) return options
  return [...options, [String(current), format(current)]]
}

/** The line widths to choose from, in points */
export const LINE_WIDTHS: readonly (readonly [string, string])[] = [
  ['0.5', '0.5 pt'],
  ['1', '1.0 pt'],
  ['1.5', '1.5 pt'],
  ['2', '2.0 pt'],
  ['3', '3.0 pt'],
]
