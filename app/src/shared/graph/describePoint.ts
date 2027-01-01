import { dateText, formatNumber } from '../cells.ts'
import type { DrawnAxis, Drawing, GraphSettings, Table } from '../engine.ts'
import { many, whole } from '../text.ts'
import { curveName, isSpread } from '../figure/curves.ts'
import { pointValues, type PointHit } from '../figure/hitTest.ts'

export interface PointText {
  /** The name of the curve, the group, or the rows of a bar */
  name: string
  /** Pairs such as “X” and “50 %” */
  rows: [string, string][]
}

/** One value of an axis with its unit. Dates are microseconds since 1970. */
function valueText(value: number, axis: DrawnAxis, unit: string): string {
  if (axis.kind === 'date') return dateText(value)
  return formatNumber(value) + (unit ? ` ${unit}` : '')
}

const ERROR_NAMES = { none: '', sd: 'SD', se: 'SE', ci95: '95% CI' }

/** What a point, a column or a bar shows, and where it comes from. */
export function describePoint(settings: GraphSettings, drawing: Drawing, table: Table, hit: PointHit): PointText | null {
  const { point } = hit
  const curve = drawing.curves[hit.curve]
  if (!curve) return null
  const unitOf = (id: string) => table.columns.find((column) => column.id === id)?.unit ?? ''
  const name = curveName(settings, curve)
  const unit = unitOf(curve.column)
  if (drawing.bars) {
    const { start, width, counts } = drawing.bars
    const text = (value: number) => formatNumber(value)
    return { name: many(counts[point], 'row'), rows: [['Range', `${text(start + point * width)} to ${text(start + (point + 1) * width)}${unit ? ` ${unit}` : ''}`]] }
  }
  const rows: [string, string][] = []
  const yAxis = curve.right && drawing.right_axis ? drawing.right_axis : drawing.y_axis
  if (hit.group) {
    const group = curve.groups[point]
    if (!group) return null
    const { low, q1, median, q3, high, mean } = group.box
    const range = (from: number, to: number) => `${valueText(from, yAxis, '')} to ${valueText(to, yAxis, unit)}`
    return { name: settings.second ? group.name : name, rows: [['Median', valueText(median, yAxis, unit)], ['Q1 to Q3', range(q1, q3)], ['n', whole(group.count)], ['Mean', valueText(mean, yAxis, unit)], ['Thin lines', range(low, high)]] }
  }
  const inGroup = isSpread(settings.kind) ? pointValues(curve, hit) : null
  if (inGroup) rows.push(['Value', valueText(inGroup.y, yAxis, unit)])
  else if (settings.kind === 'column') rows.push(['Mean', valueText(curve.y[point], yAxis, unit)])
  else {
    const place = pointValues(curve, hit)
    if (!place) return null
    rows.push(['X', valueText(place.x, drawing.x_axis, unitOf(curve.x_column))], ['Y', valueText(place.y - curve.lifted, yAxis, unit)])
  }
  const gone = hit.excluded ? curve.excluded[point] : null
  if (gone) rows.push(['Excluded', gone.reason])
  const error = gone ? null : curve.error?.[point]
  if (error !== null && error !== undefined) rows.push(['±', `${valueText(error, yAxis, unit)} (${ERROR_NAMES[settings.errors.show]})`])
  if (curve.n && !gone) rows.push(['From', `the mean of ${many(curve.n[point], 'row')}`])
  else {
    const letter = table.columns.find((column) => column.id === curve.column)?.letter
    const row = gone?.row ?? curve.row_id[point]
    rows.push(['From', `${table.name}, cell ${letter}${row > 999 ? ` in row ${whole(row)}` : row}`])
  }
  const group = inGroup && settings.second ? curve.groups.find(({ at, half }) => Math.abs(at - inGroup.x) <= half) : null
  return { name: group?.name ?? name, rows }
}
