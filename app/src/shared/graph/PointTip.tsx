import type { describePoint } from './describePoint.ts'
import './pointTip.css'

interface PointTipProps {
  text: NonNullable<ReturnType<typeof describePoint>>
  /** The place of the point on the desk, in pixels */
  x: number
  y: number
  desk: { width: number }
  view: { top: number }
}

/** The values of the point under the mouse. */
export function PointTip({ text, x, y, desk, view }: PointTipProps) {
  return (
    <div className="point-tip" style={{ left: Math.max(4, Math.min(x + 14, desk.width - 200)), top: Math.max(view.top + 4, y - 86) }}>
      <strong>{text.name}</strong>
      {text.rows.filter(([title]) => title !== 'From').map(([title, value]) => <div key={title}>{title}: {value}</div>)}
    </div>
  )
}
