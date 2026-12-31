import type { CSSProperties } from 'react'

/** The line icons of the approved design, each drawn in a 24 × 24 square. */
const PATHS = {
  table: 'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11M16 9v11',
  sheets: 'M3 4h18v16H3zM3 9h18M9 9v11m6-11v11M3 14h18',
  column: 'M3 4h18v16H3zM3 9h18M9 4v16m6-16v16M11 11v7m2-7v7',
  page: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  folder: 'M3 5h7l2 3h9v11H3z',
  import: 'M12 3v11M8 10l4 4 4-4M4 14v6h16v-6',
  export: 'M12 15V3M8 7l4-4 4 4M6 11H4v10h16V11h-2',
  plus: 'M5 12h14M12 5v14',
  close: 'M6 6l12 12M18 6 6 18',
  tick: 'M5 12l5 5 9-10',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2',
  warn: 'M12 3L2 20h20zM12 9v5M12 17h.1',
  okay: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  next: 'M9 6l6 6-6 6',
  updown: 'M8 9l4-4 4 4M8 15l4 4 4-4',
  leftPanel: 'M3 4h18v16H3zM9 4v16M5.5 8h1M5.5 11h1',
  rightPanel: 'M3 4h18v16H3zM15 4v16M17.5 8h1M17.5 11h1',
  undo: 'M4 10h10a6 6 0 0 1 6 6v2M9 5l-5 5 5 5',
  redo: 'M20 10H10a6 6 0 0 0-6 6v2M15 5l5 5-5 5',
  labels: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
  sort: 'M7 4v16M3.5 16.5 7 20l3.5-3.5M13 6h8M13 11h6M13 16h4',
  filter: 'M3 5h18l-7 8.5V20l-4-2v-4.5z',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1 1-1.1 1.8M12 17h.1',
  layout: 'M3 3h18v8H3zM3 14h8v7H3zM14 14h7v7h-7z',
  layoutPlus: 'M3 3h18v8H3zM3 14h8v7H3zM17.5 14v7M14 17.5h7',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  letters: 'M3 18 7 6l4 12M4.5 14h5M14 9v9M14 13.500a3 3 0 1 1 0 2',
  alignAxes: 'M7 3v18M7 5h12v5H7M7 14h9v5H7',
  shareAxis: 'M4 3h16v6H4zM4 12h16v6H4zM4 21h16',
  graph: 'M3 3v18h18M7 16l5-7 4 3 5-8',
  lines: 'M3 3v17h18M6 15l4-6 4 4 7-9',
  scatter: 'M3 3v18h18M8 15h1v1H8zM10 10h1v1h-1zM15 13h1v1h-1zM18 6h1v1h-1zM13 7h1v1h-1z',
  columns: 'M3 3v18h19M7 17V9h3v8zM13 17V4h3v13zM19 17v-6h2v6z',
  both: 'M3 3v17h18M6 14l5-6 4 4 5-7M8 14a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  histogram: 'M3 3v18h18M6 21v-6h4v6M10 15V7h4v14M14 12h4v9',
  stacked: 'M3 3v18h18M6 8l4-3 4 3 6-3M6 13l4-3 4 3 6-3M6 18l4-3 4 3 6-3',
  step: 'M3 4v16h18M5 16h5v-5h5V6h6',
  smooth: 'M2 18C6 18 6 6 10 6s3 12 7 12 3-9 5-10',
  pointer: 'M4 3l16 9-7 2-3 7z',
  hand: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  reader: 'M12 2v5m0 10v5M2 12h5m10 0h5M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0M12 12h.3',
  region: 'M4 8V4h4M12 4h3M19 4v4M4 12v3M4 19h4M20 20l-4-4M17.5 13.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  text: 'M4 7V4h16v3M12 4v16M9 20h6',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  gridLines: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
  legend: 'M3 4h18v16H3zM6 9h3m3 0h6M6 15h3m3 0h6',
  axes: 'M4 3v17h17M8 6h3M8 11h3M8 16h3M14 16v-3M19 16v-3',
  errorBars: 'M6 5h4M8 5v15M6 20h4M14 3h4M16 3v13M14 16h4M3 16l5-3 8-4 5-6',
  zoomIn: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6M7 10h6M10 7v6',
  zoomOut: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6M7 10h6',
  minus: 'M5 12h14',
  pen: 'M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4',
  data: 'M3 5h18v14H3zM3 14h18M10 14v5M16 14v5',
  expand: 'M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5',
  eye: 'M2 12Q12-3 22 12 12 27 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  eyeOff: 'M3 3l18 18M9 5q8-1 13 7l-3 4M5 8l-3 4q5 8 13 7',
  statistics: 'M18 6V4H5l8 8-8 8h13v-2',
  analysis: 'M3 3v18h18M7 15l4-6 4 3 6-8M7 19v-1M12 19v-4M17 19v-3',
  manuscript: 'M5 3h10l4 4v14H5zM14 3v6h5M9 12h6M9 16h6',
  library: 'M4 4v16M8 4v16M12 6v14M16 4l4 16',
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, size, color }: { name: IconName; size?: number; color?: string }) {
  const style: CSSProperties | undefined = size || color ? { width: size, height: size, color } : undefined
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" style={style}>
      <path d={PATHS[name]} />
    </svg>
  )
}
