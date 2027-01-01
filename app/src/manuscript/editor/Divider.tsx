import { useRef, type RefObject } from 'react'
import { clamp } from '../../shared/figure/units.ts'

const LEAST = 25
const STEP = 2

/** The line between the text and the PDF. Dragging it, or the arrow keys, change their width. `part` is the width of the text in percent. */
export function Divider({ box, part, onMove }: { box: RefObject<HTMLDivElement | null>; part: number; onMove: (part: number) => void }) {
  const isHeld = useRef(false)
  const move = (to: number) => onMove(clamp(to, LEAST, 100 - LEAST))
  return (
    <div
      className="write-divider"
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label="Width of the text"
      aria-valuenow={Math.round(part)}
      aria-valuemin={LEAST}
      aria-valuemax={100 - LEAST}
      title="Drag to change the width"
      onPointerDown={(event) => {
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        isHeld.current = true
      }}
      onPointerMove={(event) => {
        const size = box.current?.getBoundingClientRect()
        if (isHeld.current && size) move(((event.clientX - size.left) / size.width) * 100)
      }}
      onLostPointerCapture={() => {
        isHeld.current = false
      }}
      onKeyDown={(event) => {
        const way = { ArrowLeft: -STEP, ArrowRight: STEP }[event.key]
        if (!way) return
        event.preventDefault()
        move(part + way)
      }}
    >
      <span />
    </div>
  )
}
