import type { ReactNode } from 'react'
import { useApp } from '../app.ts'
import type { Project } from '../engine.ts'
import { kindInfo } from '../graphKinds.ts'
import { Icon } from '../Icon.tsx'
import { RenameButton } from './RenameButton.tsx'

interface ItemTabsProps {
  project: Project
  /** The ID of the open graph or page. Null while a new graph is made. */
  open: string | null
  what: 'graph' | 'page'
  name: string
  onRename: (name: string) => void
  onNew: () => void
  /** Buttons at the end */
  children: ReactNode
}

/** The graphs and pages of the project as tabs, and the name of the open one. */
export function ItemTabs({ project, open, what, name, onRename, onNew, children }: ItemTabsProps) {
  const { showGraph, showFigure, makeFigure } = useApp()
  const current = (id: string) => (id === open ? 'true' : undefined)
  return (
    <div className="item-tabs">
      <div className="item-tab-list">
        {project.graphs.map((graph) => {
          const { icon, color } = kindInfo(graph.kind)
          return (
            <button key={graph.id} aria-current={current(graph.id)} title={graph.name} onClick={() => showGraph(graph.id)}>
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
        {project.figures.map((figure) => (
          <button key={figure.id} aria-current={current(figure.id)} title={figure.name} onClick={() => showFigure(figure.id)}>
            <Icon name="layout" size={16} color="var(--icon-purple)" />
            <span className="cut">{figure.name}</span>
          </button>
        ))}
        {project.graphs.length > 0 && <button className="tool" title="New page with several graphs" aria-label="New page" onClick={() => void makeFigure()}><Icon name="layoutPlus" /></button>}
      </div>
      <RenameButton what={what} name={name} onRename={onRename} />
      {children}
    </div>
  )
}
