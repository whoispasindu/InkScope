/** The eight quick colors of the plot panel, in order. */
export const SWATCHES: readonly (readonly [string, string])[] = [
  ['Blue', '#087aff'],
  ['Red', '#f0523a'],
  ['Green', '#0b957c'],
  ['Purple', '#7551cb'],
  ['Orange', '#c77700'],
  ['Pink', '#c2378f'],
  ['Gray', '#6b7280'],
  ['Black', '#111111'],
]

/** The five color-blind-safe curve colors used by the Color preset. */
export const SAFE_COLORS: readonly string[] = ['#087aff', '#f0523a', '#0b957c', '#7551cb', '#c77700']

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

const pad2 = (value: number) => String(value).padStart(2, '0')
const pad4 = (value: number) => (value < 0 ? `-${String(-value).padStart(4, '0')}` : String(value).padStart(4, '0'))

/** Formats microseconds since 1970 UTC as "2026-01-31" or "2026-01-31 14:30". */
export function dateText(microseconds: number): string {
  if (!Number.isFinite(microseconds)) return ''
  const date = new Date(Math.round(microseconds / 1000))
  if (Number.isNaN(date.getTime())) return ''
  const day = `${pad4(date.getUTCFullYear())}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
  const hour = date.getUTCHours()
  const minute = date.getUTCMinutes()
  const second = date.getUTCSeconds()
  if (hour === 0 && minute === 0 && second === 0) return day
  if (second === 0) return `${day} ${pad2(hour)}:${pad2(minute)}`
  return `${day} ${pad2(hour)}:${pad2(minute)}:${pad2(second)}`
}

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
