import { useState, type ReactNode } from 'react'
import { useApp } from '../shared/app.ts'
import { TextField } from '../shared/controls.tsx'
import type { Project } from '../shared/engine.ts'
import { kindInfo } from '../shared/graphKinds.ts'
import { Icon } from '../shared/Icon.tsx'
import { useAway } from '../shared/useAway.ts'

interface GraphTabsProps {
  project: Project
  /** The ID of the open graph. Null while a new one is made. */
  open: string | null
  name: string
  onRename: (name: string) => void
  onNew: () => void
  /** Buttons at the end */
  children: ReactNode
}

/** The graphs of the project as tabs, and the name of the open one. */
export function GraphTabs({ project, open, name, onRename, onNew, children }: GraphTabsProps) {
  const { setOpenGraph, show } = useApp()
  const [renaming, setRenaming] = useState(false)
  const box = useAway<HTMLDivElement>(renaming, () => setRenaming(false))
  return (
    <div className="graph-tabs">
      <div className="graph-tab-list">
        {project.graphs.map((graph) => {
          const { icon, color } = kindInfo(graph.kind)
          const openIt = () => {
            setOpenGraph(graph.id)
            show('graph')
          }
          return (
            <button key={graph.id} aria-current={graph.id === open ? 'true' : undefined} title={graph.name} onClick={openIt}>
              <Icon name={icon} size={16} color={color} />
              <span className="cut">{graph.name}</span>
            </button>
          )
        })}
        {open ? (
          <button className="tool" title="New graph" aria-label="New graph" onClick={onNew}><Icon name="plus" /></button>
        ) : (
          <button aria-current="true"><Icon name="plus" size={15} />New graph</button>
        )}
      </div>
      <div className="anchor" ref={box}>
        <button className="tool" title="Name this graph" aria-label="Name this graph" aria-expanded={renaming} onClick={() => setRenaming(!renaming)}><Icon name="pen" /></button>
        {renaming && (
          <div className="pop right graph-name">
            <label className="field" onKeyDown={(event) => event.key === 'Enter' && setRenaming(false)}>
              Graph name
              <TextField value={name} onDone={onRename} />
            </label>
          </div>
        )}
      </div>
      {children}
    </div>
  )
}
