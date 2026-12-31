import { useCallback, useState } from 'react'

/** Pixels for each millimetre at 100%, the real size on paper */
const REAL_SIZE = 96 / 25.4
const SMALLEST = 1.5
const LARGEST = 24
/** Free room around the page */
export const MARGIN = 40

/** The size of a page on the screen. It fits the window until the user chooses another size. */
export function useZoom(page: { width: number; height: number }) {
  const [chosen, setChosen] = useState<number | null>(null)
  const [room, setRoom] = useState({ width: 830, height: 600 })
  const fit = Math.max(SMALLEST, Math.min((room.width - MARGIN) / page.width, (room.height - MARGIN) / page.height, 9))
  const zoom = chosen ?? fit
  return {
    /** Pixels for each millimetre */
    zoom,
    percent: Math.round((zoom / REAL_SIZE) * 100),
    fits: chosen === null,
    zoomBy: (factor: number) => setChosen(Math.max(SMALLEST, Math.min(LARGEST, zoom * factor))),
    fitPage: () => setChosen(null),
    realSize: () => setChosen(REAL_SIZE),
    room,
    setRoom: useCallback((width: number, height: number) => setRoom((now) => (now.width === width && now.height === height ? now : { width, height })), []),
  }
}

export type Zoom = ReturnType<typeof useZoom>
