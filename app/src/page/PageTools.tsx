import { ToolButton } from '../shared/stage/ToolButton.tsx'
import { usePage } from './pageContext.ts'

/** The vertical toolbar on the left of the page desk. */
export function PageTools() {
  const { figure, drawn, tab, tool, zoom, setTab, chooseTool, changeFigure, toggleAllGrid, toggleShareX } = usePage()

  const filled = drawn?.panels.filter((panel) => panel.settings !== null) ?? []
  const allGrid = filled.length > 0 && filled.every((panel) => panel.settings?.grid === true)

  return (
    <div className="stage-tools" role="toolbar" aria-label="Page tools" aria-orientation="vertical">
      <ToolButton text="Select" icon="pointer" on={tool === 'pointer'} run={() => chooseTool('pointer')} />
      <ToolButton text="Move the page" icon="hand" on={tool === 'pan'} run={() => chooseTool('pan')} />
      <span />
      <ToolButton text="Zoom in" icon="zoomIn" run={() => zoom.zoomBy(1.25)} />
      <ToolButton text="Zoom out" icon="zoomOut" run={() => zoom.zoomBy(0.8)} />
      <ToolButton text="Fit page in window" icon="fit" on={zoom.fits} run={zoom.fitPage} />
      <ToolButton text="Real size" icon="page" on={!zoom.fits && zoom.percent === 100} run={zoom.realSize} />
      <span />
      <ToolButton text="Line up the axes" icon="alignAxes" on={figure.align} run={() => changeFigure({ align: !figure.align })} />
      <ToolButton text="Share X axes" icon="shareAxis" on={figure.share_x} run={toggleShareX} />
      <ToolButton
        text="Panel letters"
        icon="letters"
        on={figure.letters !== 'none'}
        run={() => changeFigure({ letters: figure.letters === 'none' ? 'a' : 'none' })}
      />
      <ToolButton text="Grid lines in all panels" icon="gridLines" on={allGrid} run={toggleAllGrid} />
      <span />
      <ToolButton text="Axes of this panel" icon="axes" on={tab === 'axes'} run={() => setTab('axes')} />
    </div>
  )
}
