import { useCallback, useState } from 'react'
import { useApp } from '../../shared/app.ts'
import { NO_RANGE, type GraphEditor } from '../editor.ts'

export type Tool = 'pointer' | 'pan' | 'reader' | 'region' | 'text'

/** Pixels for each millimetre at 100%, the real size on paper */
const REAL_SIZE = 96 / 25.4
const SMALLEST = 1.5
const LARGEST = 24
/** Free room around the page */
export const MARGIN = 40

const HINTS: Partial<Record<Tool, string>> = {
  reader: 'Move over the graph to read values.',
  region: 'Drag over the part of the graph you want to see.',
  text: 'Click where the text should go.',
}

/** The tool, the size of the page on the screen, and what the tool buttons do. */
export function useStage(editor: GraphEditor) {
  const { say } = useApp()
  const { page } = editor.settings
  const [tool, setTool] = useState<Tool>('pointer')
  const [chosenZoom, setZoom] = useState<number | null>(null)
  const [room, setRoom] = useState({ width: 830, height: 600 })
  const [openNote, setOpenNote] = useState<number | null>(null)
  const [dataOpen, setDataOpen] = useState(false)

  const fit = Math.max(SMALLEST, Math.min((room.width - MARGIN) / page.width, (room.height - MARGIN) / page.height, 9))
  const zoom = chosenZoom ?? fit
  const zoomBy = (factor: number) => setZoom(Math.max(SMALLEST, Math.min(LARGEST, zoom * factor)))

  return {
    tool,
    choose: (next: Tool) => {
      setTool(next)
      setOpenNote(null)
      const hint = next === 'pan' && chosenZoom === null ? 'Zoom in first, then drag to move around.' : HINTS[next]
      if (hint) say(hint)
    },
    zoom,
    percent: Math.round((zoom / REAL_SIZE) * 100),
    zoomBy,
    fitPage: () => setZoom(null),
    /** Shows all data again after a part was chosen, and the whole page. */
    fitData: () => {
      const { x_axis, y_axis, right_axis } = editor.settings
      if ([x_axis, y_axis, right_axis].some((axis) => axis.low !== null || axis.high !== null || axis.step !== null)) editor.change({ x_axis: NO_RANGE, y_axis: NO_RANGE, right_axis: NO_RANGE })
      setZoom(null)
    },
    room,
    setRoom: useCallback((width: number, height: number) => setRoom((now) => (now.width === width && now.height === height ? now : { width, height })), []),
    openNote,
    setOpenNote,
    dataOpen,
    setDataOpen,
  }
}

export type Stage = ReturnType<typeof useStage>
