import { useState, type ReactNode } from 'react'
import { ANALYSIS_KINDS } from '../shared/analysisKinds.ts'
import { useApp } from '../shared/app.ts'
import type { MenuItem } from '../shared/controls.tsx'
import type { AnalysisKind, Project } from '../shared/engine.ts'
import { useStartAnalysis } from '../shared/useStartAnalysis.ts'
import { kindInfo } from '../shared/graphKinds.ts'
import { Icon } from '../shared/Icon.tsx'
import { ItemTabs } from '../shared/project/ItemTabs.tsx'
import { ProjectFrame } from '../shared/project/ProjectFrame.tsx'
import { ZoomStatus } from '../shared/stage/ZoomStatus.tsx'
import { CellStore } from '../shared/sheet/cellStore.ts'
import { useSheetState } from '../shared/sheet/useSheetState.ts'
import { many } from '../shared/text.ts'
import { DataBelow } from '../shared/sheet/DataBelow.tsx'
import { GraphContext, type GraphEditor, type Pane } from '../shared/graph/editor.ts'
import './graph.css'
import { ObjectManager } from '../shared/graph/ObjectManager.tsx'
import { PlotDetails } from './panel/PlotDetails.tsx'
import { GraphStage } from './stage/GraphStage.tsx'
import { useStage } from './stage/useStage.ts'
import { chooseKind } from './chooseKind.ts'
import { curveAnalysis } from './curveAnalysis.ts'
import { usePoint } from '../shared/graph/usePoint.ts'
import { curveStyle, isSpread, isXY } from '../shared/figure/curves.ts'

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
  const { say, makeAnalysis } = useApp()
  const startAnalysis = useStartAnalysis()
  const sheet = useSheetState(project, editor.table.id)
  const [store] = useState(() => new CellStore(say))
  const stage = useStage(editor)
  const point = usePoint(editor, sheet, store, open ?? '')
  const { settings, kinds, drawing, change } = editor
  const shownCurves = drawing?.curves.filter((curve) => curveStyle(settings, curve).show).length ?? 0
  const analyse = (kind: AnalysisKind) => {
    const analysis = curveAnalysis(kind, settings)
    void (kind === 'compare' ? startAnalysis(kind, editor.table, analysis.ys, settings.group, settings.second) : makeAnalysis(analysis))
  }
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
              { text: isSpread(settings.kind) ? 'Marks of a test' : 'Error bars', run: pane('errors') },
              { text: 'Page size and text', run: pane('page') },
              { text: 'Add text', run: () => stage.choose('text') },
              { text: 'Fit all data', run: stage.fitData },
            ],
          },
          {
            name: 'Analysis',
            items: [
              ...ANALYSIS_KINDS.map(({ kind, name }) => ({ text: name, run: () => analyse(kind) })),
              { text: 'Select a part of the curve', off: !isXY(settings.kind), run: () => stage.choose('part') },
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
            <ZoomStatus zoom={stage} />
          </>
        }
      >
        <ItemTabs project={project} open={open} what="graph" name={editor.name} onRename={onRename} onNew={onNew}>
          <button className="tool" title="Show or hide the data" aria-label="Show or hide the data" aria-pressed={stage.dataOpen} onClick={() => stage.setDataOpen(!stage.dataOpen)}><Icon name="data" /></button>
        </ItemTabs>
        {top}
        <GraphStage stage={stage} point={point} onShowData={() => stage.setDataOpen(true)} />
        {stage.dataOpen && <DataBelow sheet={{ ...sheet, select: point.pickCells }} store={store} onClose={() => stage.setDataOpen(false)} />}
        {bottom}
      </ProjectFrame>
    </GraphContext>
  )
}
