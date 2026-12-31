import { useState } from 'react'
import { TextField } from '../controls.tsx'
import { Icon } from '../Icon.tsx'
import { useAway } from '../useAway.ts'

/** The pen: a small window with the name of a graph, a page or a report. */
export function RenameButton({ what, name, onRename }: { what: 'graph' | 'page' | 'report'; name: string; onRename: (name: string) => void }) {
  const [open, setOpen] = useState(false)
  const box = useAway<HTMLDivElement>(open, () => setOpen(false))
  return (
    <div className="anchor" ref={box}>
      <button className="tool" title={`Name this ${what}`} aria-label={`Name this ${what}`} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="pen" /></button>
      {open && (
        <div className="pop right item-name">
          <label className="field" onKeyDown={(event) => event.key === 'Enter' && setOpen(false)}>
            {what[0].toUpperCase() + what.slice(1)} name
            <TextField value={name} onDone={onRename} />
          </label>
        </div>
      )}
    </div>
  )
}
