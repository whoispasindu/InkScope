import type { ReactNode } from 'react'
import { useAway } from '../shared/useAway.ts'

interface PopFormProps {
  name: string
  title: string
  icon: ReactNode
  open: boolean
  onToggle: () => void
  onClose: () => void
  children: ReactNode
}

/** A toolbar button with a small form below it. */
export function PopForm({ name, title, icon, open, onToggle, onClose, children }: PopFormProps) {
  const box = useAway<HTMLDivElement>(open, onClose)
  return (
    <div className="anchor" ref={box}>
      <button title={title} aria-label={title} aria-expanded={open} onClick={onToggle}>
        {icon}
        <span className="sheet-word">{name}</span>
      </button>
      {open && <div className="pop sheet-form">{children}</div>}
    </div>
  )
}
