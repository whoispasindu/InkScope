import { askEngine } from '../shared/engine.ts'
import { columnColor } from '../shared/sheet/columns.ts'
import './panels.css'
import { useSheet } from '../shared/sheet/sheet.ts'
import { useColumnQuery } from '../shared/sheet/useColumnQuery.ts'

function nice(value: number): number {
  if (value === 0) return 0
  const unit = 10 ** Math.floor(Math.log10(Math.abs(value))) / 2
  return Math.ceil(value / unit) * unit
}

function formatTick(value: number): string {
  return String(Number(value.toPrecision(3)) || 0)
}

function formatDateTick(microseconds: number): string {
  const date = new Date(Math.trunc(microseconds / 1000))
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString().split('T')[0]
}

function curvePath(x: number[], y: number[], mapX: (value: number) => number, mapY: (value: number) => number, points: boolean): string {
  const count = Math.min(x.length, y.length)
  if (!count) return ''
  const parts: string[] = []
  for (let i = 0; i < count; i++) {
    parts.push(`${mapX(x[i]).toFixed(1)} ${mapY(y[i]).toFixed(1)}${points ? 'h.01' : ''}`)
  }
  return `M${parts.join(points ? 'M' : 'L')}`
}

/** A longer name does not fit below the picture. */
const LONGEST_NAME = 30

const loadQuickLook = (table: string, column: string, signal: AbortSignal) =>
  askEngine('quick_look', { table, column }, { signal })

/** Small live curve preview for the selected Y column. */
export function QuickLook() {
  const { table, column } = useSheet()
  const { ready, value: data } = useColumnQuery(table, column.id, loadQuickLook)

  if (!ready) return <p className="sheet-note">…</p>
  if (!data || !data.curves.length || !data.curves[0].x.length) {
    return <p className="sheet-note">Select a Y column to see its curve here.</p>
  }

  const [minX, maxX] = data.x_range
  const [minY, maxY] = data.y_range
  const isDate = data.x_kind === 'date'

  const x0 = isDate ? minX : minX < 0 ? -nice(-minX) : 0
  const x1 = isDate ? maxX : maxX > 0 ? nice(maxX) : x0 < 0 ? 0 : 1
  const y0 = minY < -0.05 * Math.max(0, maxY) ? -nice(-minY) : 0
  const y1 = maxY > 0 ? nice(maxY) : y0 < 0 ? 0 : 1

  const spanX = x1 - x0
  const spanY = y1 - y0
  const mapX = (value: number) => (spanX ? 34 + ((value - x0) / spanX) * 216 : 142)
  const mapY = (value: number) => (spanY ? Math.min(140, 140 - ((value - y0) / spanY) * 130) : 75)

  const mainCurve = data.curves[0]
  const others = data.ordered ? data.curves.slice(1) : []
  const asPoints = !data.ordered || mainCurve.x.length === 1

  const columnIndex = table.columns.findIndex((item) => item.id === column.id)
  const color = columnColor(table.columns, columnIndex)

  const xName = data.x_name.length > LONGEST_NAME ? `${data.x_name.slice(0, LONGEST_NAME)}…` : data.x_name
  const xLabel = xName + (data.x_unit ? ` (${data.x_unit})` : '')
  const yTitle = column.name || column.letter
  const ariaLabel = `${yTitle} against ${data.x_name}`
  const caption =
    yTitle +
    (column.unit ? ` (${column.unit})` : '') +
    (column.comment ? `, ${column.comment}` : '') +
    (others.length > 0 ? '. Other columns in gray.' : '.')

  return (
    <>
      <svg className="sheet-chart" viewBox="0 0 260 172" role="img" aria-label={ariaLabel}>
        <path className="sheet-chart-axis" d="M34 10V140H250" />
        {others.map((curve) => (
          <path key={curve.column} className="sheet-chart-other" d={curvePath(curve.x, curve.y, mapX, mapY, false)} />
        ))}
        <path
          className="sheet-chart-line"
          d={curvePath(mainCurve.x, mainCurve.y, mapX, mapY, asPoints)}
          stroke={color}
          strokeWidth={asPoints ? 3.4 : 2}
        />
        <g className="sheet-chart-labels">
          <text x="27" y="16" textAnchor="end">
            {formatTick(y1)}
          </text>
          <text x="27" y="143" textAnchor="end">
            {formatTick(y0)}
          </text>
          <text x="34" y="154" textAnchor={isDate ? 'start' : 'middle'}>
            {isDate ? formatDateTick(x0) : formatTick(x0)}
          </text>
          <text x="250" y="154" textAnchor="end">
            {isDate ? formatDateTick(x1) : formatTick(x1)}
          </text>
          <text x="142" y="166" textAnchor="middle">
            {xLabel}
          </text>
        </g>
      </svg>
      <p className="sheet-caption">{caption}</p>
    </>
  )
}
