import { formatDate, formatNumber } from '../shared/cells.ts'
import type { DrawnAxis, Drawing, GraphSettings, Table } from '../shared/engine.ts'
import { many, whole } from '../shared/text.ts'
import { curveName } from './curves.ts'

export interface PointText {
  /** The name of the curve, the group, or the rows of a bar */
  name: string
  /** Pairs such as “X” and “50 %” */
  rows: [string, string][]
}

/** One value of an axis with its unit. Dates are microseconds since 1970. */
function valueText(value: number, axis: DrawnAxis, unit: string): string {
  if (axis.kind === 'date') return formatDate(new Date(value / 1000).toISOString().replace('Z', ''))
  return formatNumber(value) + (unit ? ` ${unit}` : '')
}

const ERROR_NAMES = { none: '', sd: 'SD', se: 'SE', ci95: '95% CI' }

/** What a point, a column or a bar shows, and where it comes from. */
export function describePoint(settings: GraphSettings, drawing: Drawing, table: Table, curveIndex: number, point: number): PointText | null {
  const curve = drawing.curves[curveIndex]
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
  if (settings.kind === 'column') rows.push(['Mean', valueText(curve.y[point], yAxis, unit)])
  else rows.push(['X', valueText(curve.x[point], drawing.x_axis, unitOf(curve.x_column))], ['Y', valueText(curve.y[point] - curve.lifted, yAxis, unit)])
  const error = curve.error?.[point]
  if (error !== null && error !== undefined) rows.push(['±', `${valueText(error, yAxis, unit)} (${ERROR_NAMES[settings.errors.show]})`])
  if (curve.n) rows.push(['From', `the mean of ${many(curve.n[point], 'row')}`])
  else {
    const letter = table.columns.find((column) => column.id === curve.column)?.letter
    rows.push(['From', `${table.name}, cell ${letter}${curve.row_id[point] > 999 ? ` in row ${whole(curve.row_id[point])}` : curve.row_id[point]}`])
  }
  return { name, rows }
}
