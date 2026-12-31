import { ToolButton } from '../shared/stage/ToolButton.tsx'
import { useExport } from './exportContext.ts'

/** Interaction tool for the export preview canvas. */
export type PreviewTool = 'pointer' | 'pan'

interface PreviewToolsProps {
  tool: PreviewTool
  onTool: (tool: PreviewTool) => void
  showEdges: boolean
  onToggleEdges: () => void
  isRealSize: boolean
}

/** Vertical tool rail on the left of the export preview stage. */
export function PreviewTools({ tool, onTool, showEdges, onToggleEdges, isRealSize }: PreviewToolsProps) {
  const { zoom } = useExport()

  return (
    <div className="stage-tools" role="toolbar" aria-label="Graph tools" aria-orientation="vertical">
      <ToolButton text="Select" icon="pointer" on={tool === 'pointer'} run={() => onTool('pointer')} />
      <ToolButton text="Move the page" icon="hand" on={tool === 'pan'} run={() => onTool('pan')} />
      <span />
      <ToolButton text="Zoom in" icon="zoomIn" run={() => zoom.zoomBy(1.25)} />
      <ToolButton text="Zoom out" icon="zoomOut" run={() => zoom.zoomBy(0.8)} />
      <ToolButton text="Fit in the window" icon="fit" on={zoom.fits} run={zoom.fitPage} />
      <button
        type="button"
        className="tool"
        title="Real size on paper"
        aria-label="Real size on paper"
        aria-pressed={isRealSize}
        onClick={zoom.realSize}
      >
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4" />
        </svg>
      </button>
      <span />
      <ToolButton text="Show the edges of each panel" icon="layout" on={showEdges} run={onToggleEdges} />
    </div>
  )
}
