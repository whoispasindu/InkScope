const WIDTH = 18

/** The marks of a ruler in millimetres: long at every tenth, middle at every fifth. */
function marks(zoom: number, start: number, length: number, room: number) {
  const step = zoom > 25 ? 1 : zoom > 13 ? 5 : zoom > 6.5 ? 10 : zoom > 3 ? 20 : zoom > 1.8 ? 50 : 100
  const small = step / 10
  const lines: { at: number; long: number }[] = []
  const texts: { at: number; text: string }[] = []
  const first = Math.max(0, Math.ceil(-start / (small * zoom)))
  for (let i = first; i * small <= length + 1e-6; i++) {
    const at = Math.round(WIDTH + start + i * small * zoom) + 0.5
    if (at > room + WIDTH) break
    lines.push({ at, long: i % 10 === 0 ? 7 : i % 5 === 0 ? 5 : 3 })
    if (i % 10 === 0) texts.push({ at: at + 3, text: String(i * small) })
  }
  return { lines, texts }
}

interface RulersProps {
  zoom: number
  page: { width: number; height: number }
  /** Where the page starts on the screen, and how much room there is */
  left: number
  top: number
  room: { width: number; height: number }
}

/** The rulers above and beside the page, in millimetres. */
export function Rulers({ zoom, page, left, top, room }: RulersProps) {
  const across = marks(zoom, left, page.width, room.width)
  const down = marks(zoom, top, page.height, room.height)
  return (
    <div aria-hidden="true">
      <svg className="graph-ruler" width="100%" height={WIDTH}>
        <path d={across.lines.map(({ at, long }) => `M${at} 17v-${long}`).join('')} />
        {across.texts.map(({ at, text }) => <text key={text} x={at} y="9">{text}</text>)}
      </svg>
      <svg className="graph-ruler" width={WIDTH} height="100%">
        <path d={down.lines.map(({ at, long }) => `M17 ${at}h-${long}`).join('')} />
        {down.texts.map(({ at, text }) => <text key={text} transform={`translate(9 ${at}) rotate(-90)`}>{text}</text>)}
      </svg>
      <span className="graph-ruler graph-ruler-corner">mm</span>
    </div>
  )
}
