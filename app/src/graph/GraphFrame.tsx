import { useState, type ReactNode } from 'react'
import { useApp } from '../shared/app.ts'
import type { MenuItem } from '../shared/controls.tsx'
import type { Project } from '../shared/engine.ts'
import { kindInfo } from '../shared/graphKinds.ts'
import { Icon } from '../shared/Icon.tsx'
import { ProjectFrame } from '../shared/project/ProjectFrame.tsx'
import { CellStore } from '../shared/sheet/cellStore.ts'
import { useSheetState } from '../shared/sheet/useSheetState.ts'
import { many } from '../shared/text.ts'
import { DataBelow } from './DataBelow.tsx'
import { GraphContext, type GraphEditor, type Pane } from './editor.ts'
import './graph.css'
import { GraphTabs } from './GraphTabs.tsx'
import { ObjectManager } from './ObjectManager.tsx'
import { PlotDetails } from './panel/PlotDetails.tsx'
import { GraphStage } from './stage/GraphStage.tsx'
import { useStage } from './stage/useStage.ts'
import { chooseKind } from './chooseKind.ts'
import { usePoint } from './usePoint.ts'
import { curveStyle, isXY } from './curves.ts'

interface GraphFrameProps {
  project: Project
  editor: GraphEditor
  /** The ID of the open graph. Null while a new one is made. */
  open: string | null
  onRename: (name: string) => void
  onNew: () => void
  onSheet: (id: string) => void
  /** More items of the Graph menu */
  items?: MenuItem[]
  action?: ReactNode
  history?: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean }
  /** Between the tabs and the page */
  top?: ReactNode
  /** Below the page */
  bottom?: ReactNode
}

/** Everything that a saved graph and a new graph have in common: the page, its tools, the data and the settings. */
export function GraphFrame({ project, editor, open, onRename, onNew, onSheet, items = [], action, history, top, bottom }: GraphFrameProps) {
  const { say } = useApp()
  const sheet = useSheetState(project, editor.table.id)
  const [store] = useState(() => new CellStore(say))
  const stage = useStage(editor)
  const point = usePoint(editor, sheet, store)
  const { settings, kinds, drawing, change } = editor
  const shownCurves = drawing?.curves.filter((curve) => curveStyle(settings, curve).show).length ?? 0
  const pane = (name: Pane) => () => editor.showPane(name)

  return (
    <GraphContext value={editor}>
      <ProjectFrame
        project={project}
        sheet={open ? undefined : editor.table.id}
        graph={open ?? undefined}
        onSheet={onSheet}
        action={action}
        history={history}
        view={[
          { text: `${stage.dataOpen ? 'Hide' : 'Show'} data`, run: () => stage.setDataOpen(!stage.dataOpen) },
          { text: 'Zoom in', run: () => stage.zoomBy(1.25) },
          { text: 'Zoom out', run: () => stage.zoomBy(0.8) },
          { text: 'Fit page in window', run: stage.fitPage },
        ]}
        menus={[
          { name: 'Plot', items: kinds.map((choice) => ({ text: kindInfo(choice.kind).name, off: !choice.graph, chosen: choice.kind === settings.kind, run: () => chooseKind(choice, change) })) },
          {
            name: 'Graph',
            items: [
              ...items,
              { text: 'Data and type', run: pane('data') },
              { text: 'Axes', run: pane('axes') },
              { text: 'Error bars', run: pane('errors') },
              { text: 'Page size and text', run: pane('page') },
              { text: 'Add text', run: () => stage.choose('text') },
              { text: 'Fit all data', run: stage.fitData },
            ],
          },
        ]}
        side={(done) => <ObjectManager onPick={done} />}
        panelName="plot details"
        panel={<PlotDetails />}
        status={
          <>
            <span className="cut">{editor.name} · {isXY(settings.kind) ? many(shownCurves, 'curve') : kindInfo(settings.kind).name}</span>
            <span className="project-space" />
            <span>{settings.page.width} × {settings.page.height} mm</span>
            <span className="graph-zoom">
              <button className="tool" title="Zoom out" aria-label="Zoom out" onClick={() => stage.zoomBy(0.8)}><Icon name="minus" size={13} /></button>
              <span title="100% is the real size on paper">{stage.percent}%</span>
              <button className="tool" title="Zoom in" aria-label="Zoom in" onClick={() => stage.zoomBy(1.25)}><Icon name="plus" size={13} /></button>
            </span>
          </>
        }
      >
        <GraphTabs project={project} open={open} name={editor.name} onRename={onRename} onNew={onNew}>
          <button className="tool" title="Show or hide the data" aria-label="Show or hide the data" aria-pressed={stage.dataOpen} onClick={() => stage.setDataOpen(!stage.dataOpen)}><Icon name="data" /></button>
        </GraphTabs>
        {top}
        <GraphStage stage={stage} point={point} onShowData={() => stage.setDataOpen(true)} />
        {stage.dataOpen && <DataBelow sheet={{ ...sheet, select: point.pickCells }} store={store} onClose={() => stage.setDataOpen(false)} />}
        {bottom}
      </ProjectFrame>
    </GraphContext>
  )
}
