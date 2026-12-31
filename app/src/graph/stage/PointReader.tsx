import type { CSSProperties } from 'react'
import { Icon } from '../../shared/Icon.tsx'
import type { PointText } from '../../shared/graph/describePoint.ts'

interface PointReaderProps {
  text: PointText
  place: CSSProperties
  onClose: () => void
  onShowData: () => void
}

/** The small window with the values of the selected point. */
export function PointReader({ text, place, onClose, onShowData }: PointReaderProps) {
  return (
    <div className="graph-reader" role="group" aria-label="Selected point" style={place}>
      <div className="graph-reader-head">
        <strong className="cut" title={text.name}>{text.name}</strong>
        <button className="tool" title="Close" aria-label="Close" onClick={onClose}><Icon name="close" size={15} /></button>
      </div>
      {text.rows.map(([name, value]) => (
        <div key={name} className="graph-reader-row">
          <span>{name}</span>
          <span>{value}</span>
        </div>
      ))}
      <button className="box" onClick={onShowData}><Icon name="table" size={16} color="var(--icon-table)" />Show in data</button>
    </div>
  )
}
