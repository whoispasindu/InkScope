import { useState } from 'react'
import { useApp } from '../shared/app.ts'
import { CheckBar } from '../shared/CheckBar.tsx'
import type { Project, SavedFigure } from '../shared/engine.ts'
import { useFigure } from '../shared/figure/useFigure.ts'
import { freeName } from '../shared/freeName.ts'
import { GraphContext, type GraphEditor } from '../shared/graph/editor.ts'
import { usePoint } from '../shared/graph/usePoint.ts'
import { Icon } from '../shared/Icon.tsx'
import { PANELS } from '../shared/newFigure.ts'
import { ItemTabs } from '../shared/project/ItemTabs.tsx'
import { ProjectFrame } from '../shared/project/ProjectFrame.tsx'
import { CellStore } from '../shared/sheet/cellStore.ts'
import { DataBelow } from '../shared/sheet/DataBelow.tsx'
import { useOpenSheet } from '../shared/sheet/useOpenSheet.ts'
import { useSheetState } from '../shared/sheet/useSheetState.ts'
import { useZoom } from '../shared/stage/useZoom.ts'
import { ZoomStatus } from '../shared/stage/ZoomStatus.tsx'
import { many } from '../shared/text.ts'
import { expectedSize } from './layouts.ts'
import { PageButtons } from './PageButtons.tsx'
import { PageContext, usePage } from './pageContext.ts'
import { PageObjects } from './PageObjects.tsx'
import { pageRepairs } from './pageRepairs.ts'
import { PageStage } from './PageStage.tsx'
import { PageDetails } from './panel/PageDetails.tsx'
import { usePageActions } from './usePageActions.ts'
import { usePageChoice, type PageTool } from './usePageChoice.ts'
import { usePanelEditor } from './usePanelEditor.ts'
import './page.css'

/** Everything around one page: its menus, the desk, the data, the checks and the settings. */
export function PageFrame({ project, figure }: { project: Project; figure: SavedFigure }) {
  const { change, linkToPaper, say, makeGraph, makeFigure, showFigure } = useApp()
  const openSheet = useOpenSheet()
  const [dataOpen, setDataOpen] = useState(false)
  const count = PANELS[figure.layout]
  const { setTool, ...choice } = usePageChoice(count)
  const { place, setTab, setAddingAt } = choice

  const { figure: drawn, layout, problem, busy } = useFigure(project, figure.id)
  const size = drawn ? { width: drawn.width, height: drawn.height } : expectedSize(figure)
  const zoom = useZoom(size)
  const actions = usePageActions(figure, drawn, { ...choice, setTool })
  const { changeFigure, swapPanels } = actions
  const editor = usePanelEditor({ project, figure, drawn, busy, choice, changePanel: actions.changePanel })

  const chooseTool = (tool: PageTool) => {
    setTool(tool)
    setAddingAt(null)
    if (tool === 'pan' && zoom.fits) say('Zoom in first, then drag to move around.')
  }
  const copyPage = async () => {
    const { id: _, name, ...settings } = figure
    const made = await change('add_figure', { name: freeName(`${name} copy`, [...project.figures, ...project.graphs]), changes: settings })
    if (made) showFigure(made.figure)
  }
  const removePage = async () => {
    if (await change('remove_figure', { figure: figure.id })) say(`“${figure.name}” is deleted. Undo brings it back.`)
  }
  const filled = figure.panels.slice(0, count).filter((panel) => panel.graph).length

  return (
    <PageContext value={{ project, figure, drawn, layout, problem, busy, size, zoom, editor, chooseTool, ...choice, ...actions }}>
      <GraphContext value={editor}>
        <ProjectFrame
          project={project}
          figure={figure.id}
          onSheet={(id) => {
            const table = project.tables.find((item) => item.id === id)
            if (table) openSheet(table)
          }}
          view={[
            { text: `${dataOpen ? 'Hide' : 'Show'} data`, off: !editor, run: () => setDataOpen(!dataOpen) },
            { text: 'Zoom in', run: () => zoom.zoomBy(1.25) },
            { text: 'Zoom out', run: () => zoom.zoomBy(0.8) },
            { text: 'Fit page in window', run: zoom.fitPage },
            { text: 'Real size', run: zoom.realSize },
          ]}
          menus={[
            {
              name: 'Page',
              items: [
                { text: 'New page', run: () => void makeFigure() },
                { text: 'Copy this page', run: () => void copyPage() },
                { text: 'Delete this page', run: () => void removePage() },
                { text: 'Link to the paper', run: () => linkToPaper({ figure: figure.id }) },
              ],
            },
            {
              name: 'Panel',
              items: [
                {
                  text: 'Choose a graph',
                  run: () => {
                    setTab('panel')
                    setAddingAt(place)
                  },
                },
                { text: 'Move back', off: place === 0, run: () => swapPanels(place, place - 1) },
                { text: 'Move forward', off: place === count - 1, run: () => swapPanels(place, place + 1) },
                { text: 'Take off this page', off: !editor, run: () => actions.clearPanel(place) },
                { text: 'Undo all changes in this panel', off: !drawn?.panels[place]?.changed, run: () => actions.resetPanel(place) },
              ],
            },
          ]}
          side={(done) => <PageObjects onPick={done} />}
          panelName="page details"
          panel={<PageDetails />}
          status={
            <>
              <span className="cut">{figure.name} · {many(filled, 'graph')}</span>
              <span className="project-space" />
              <span>{size.width} × {size.height} mm</span>
              <ZoomStatus zoom={zoom} />
            </>
          }
        >
          <ItemTabs
            project={project}
            open={figure.id}
            what="page"
            name={figure.name}
            onRename={(name) => {
              if (name !== figure.name) changeFigure({ name })
            }}
            onNew={() => makeGraph({ table: project.tables[0].id })}
          >
            <button className="tool" title="Show or hide the data" aria-label="Show or hide the data" aria-pressed={dataOpen} disabled={!editor} onClick={() => setDataOpen(!dataOpen)}>
              <Icon name="data" />
            </button>
          </ItemTabs>
          {editor ? (
            <DeskWithData editor={editor} dataOpen={dataOpen} onCloseData={() => setDataOpen(false)} />
          ) : (
            <PageStage point={null} />
          )}
          <PageButtons />
          <CheckBar
            checks={drawn && layout ? pageRepairs(figure, drawn, layout, actions) : []}
            good={filled ? `Fits the paper: ${size.width} × ${size.height} mm, text ${figure.size} pt.` : 'Add a graph to a panel to begin.'}
          />
        </ProjectFrame>
      </GraphContext>
    </PageContext>
  )
}

/** The desk, and below it the data of the chosen panel. A click on a point shows its row. */
function DeskWithData({ editor, dataOpen, onCloseData }: { editor: GraphEditor; dataOpen: boolean; onCloseData: () => void }) {
  const { say } = useApp()
  const { project, figure, place } = usePage()
  const [store] = useState(() => new CellStore(say))
  const sheet = useSheetState(project, editor.table.id)
  const point = usePoint(editor, sheet, store, `${figure.id} ${place}`)
  return (
    <>
      <PageStage point={point} />
      {dataOpen && <DataBelow sheet={{ ...sheet, select: point.pickCells }} store={store} onClose={onCloseData} />}
    </>
  )
}
