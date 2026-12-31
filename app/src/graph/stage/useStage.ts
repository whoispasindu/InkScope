import { useState } from 'react'
import { useApp } from '../../shared/app.ts'
import { useZoom } from '../../shared/stage/useZoom.ts'
import { NO_RANGE, type GraphEditor } from '../../shared/graph/editor.ts'

export type Tool = 'pointer' | 'pan' | 'reader' | 'region' | 'text'

const HINTS: Partial<Record<Tool, string>> = {
  reader: 'Move over the graph to read values.',
  region: 'Drag over the part of the graph you want to see.',
  text: 'Click where the text should go.',
}

/** The tool, the size of the page on the screen, and what the tool buttons do. */
export function useStage(editor: GraphEditor) {
  const { say } = useApp()
  const zoom = useZoom(editor.settings.page)
  const [tool, setTool] = useState<Tool>('pointer')
  const [openNote, setOpenNote] = useState<number | null>(null)
  const [dataOpen, setDataOpen] = useState(false)

  return {
    ...zoom,
    tool,
    choose: (next: Tool) => {
      setTool(next)
      setOpenNote(null)
      const hint = next === 'pan' && zoom.fits ? 'Zoom in first, then drag to move around.' : HINTS[next]
      if (hint) say(hint)
    },
    /** Shows all data again after a part was chosen, and the whole page. */
    fitData: () => {
      const { x_axis, y_axis, right_axis } = editor.settings
      if ([x_axis, y_axis, right_axis].some((axis) => axis.low !== null || axis.high !== null || axis.step !== null)) editor.change({ x_axis: NO_RANGE, y_axis: NO_RANGE, right_axis: NO_RANGE })
      zoom.fitPage()
    },
    openNote,
    setOpenNote,
    dataOpen,
    setDataOpen,
  }
}

export type Stage = ReturnType<typeof useStage>
