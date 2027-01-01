import { useState, type ReactNode } from 'react'
import { useAway } from '../../shared/useAway.ts'

interface PopButtonProps {
  /** What the button does, for its tip and for screen readers */
  name: string
  className?: string
  off?: boolean
  face: ReactNode
  /** The small window. `close` closes it. */
  children: (close: () => void) => ReactNode
}

/** A button of the toolbar with a small window below it */
export function PopButton({ name, className, off, face, children }: PopButtonProps) {
  const [open, setOpen] = useState(false)
  const box = useAway<HTMLDivElement>(open, () => setOpen(false))
  return (
    <div className="anchor" ref={box}>
      <button className={className} title={name} aria-label={name} aria-haspopup="dialog" aria-expanded={open} disabled={off} onClick={() => setOpen(!open)}>{face}</button>
      {open && <div className="pop write-pop" role="dialog" aria-label={name}>{children(() => setOpen(false))}</div>}
    </div>
  )
}
