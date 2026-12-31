import type { ReactNode } from 'react'
import { MenuButton, type MenuItem } from '../shared/controls.tsx'
import { Icon } from '../shared/Icon.tsx'

interface ReportToolbarProps {
  kinds: MenuItem[]
  uses: MenuItem[]
  onRun: () => void
  allFolded: boolean
  onFoldAll: () => void
  dataOpen: boolean
  onData: () => void
  /** The button for the name */
  rename: ReactNode
}

/** The buttons above a report. */
export function ReportToolbar({ kinds, uses, onRun, allFolded, onFoldAll, dataOpen, onData, rename }: ReportToolbarProps) {
  const fold = allFolded ? 'Open all sections' : 'Fold all sections'
  return (
    <div className="report-toolbar">
      <MenuButton className="box" items={kinds}><Icon name="plus" size={15} />New analysis</MenuButton>
      <button className="box" onClick={onRun}><Icon name="again" size={16} />Run on another sheet</button>
      <MenuButton className="box" items={uses}>Use results<Icon name="down" size={14} /></MenuButton>
      <span className="project-space" />
      {rename}
      <button className="tool" title={fold} aria-label={fold} onClick={onFoldAll}><Icon name="collapse" /></button>
      <button className="tool" title="Show or hide the data" aria-label="Show or hide the data" aria-pressed={dataOpen} onClick={onData}><Icon name="data" /></button>
    </div>
  )
}
