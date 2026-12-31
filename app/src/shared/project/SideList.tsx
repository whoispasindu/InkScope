import { useState, type ReactNode } from 'react'
import { Icon } from '../Icon.tsx'
import './project.css'

/** The list below the project tree: the columns of a sheet, or the parts of a graph. */
export function SideList({ name, children }: { name: string; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  return (
    <div className="side-list">
      <button type="button" className="leaf side-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{name}</span>
        <Icon name={open ? 'up' : 'down'} size={15} />
      </button>
      {open && children}
    </div>
  )
}
