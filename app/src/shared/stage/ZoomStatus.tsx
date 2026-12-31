import { Icon } from '../Icon.tsx'
import './stage.css'
import type { Zoom } from './useZoom.ts'

/** The zoom in the line at the bottom. */
export function ZoomStatus({ zoom }: { zoom: Pick<Zoom, 'percent' | 'zoomBy'> }) {
  return (
    <span className="zoom-status">
      <button className="tool" title="Zoom out" aria-label="Zoom out" onClick={() => zoom.zoomBy(0.8)}><Icon name="minus" size={13} /></button>
      <span title="100% is the real size on paper">{zoom.percent}%</span>
      <button className="tool" title="Zoom in" aria-label="Zoom in" onClick={() => zoom.zoomBy(1.25)}><Icon name="plus" size={13} /></button>
    </span>
  )
}
