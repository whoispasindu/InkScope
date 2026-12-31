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
  graph: 'M3 3v18h18M7 16l5-7 4 3 5-8',
  lines: 'M3 3v17h18M6 15l4-6 4 4 7-9',
  scatter: 'M3 3v18h18M8 15h1v1H8zM10 10h1v1h-1zM15 13h1v1h-1zM18 6h1v1h-1zM13 7h1v1h-1z',
  columns: 'M3 3v18h19M7 17V9h3v8zM13 17V4h3v13zM19 17v-6h2v6z',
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
