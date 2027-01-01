import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useApp } from '../shared/app.ts'
import { limitText } from '../shared/analysisText.ts'
import { EXCLUDED_COLOR, symbolPath } from '../shared/figure/symbols.ts'
import { clamp, round2 } from '../shared/figure/units.ts'
import { makeAxis, roundToAxis, type Axis } from './axis.ts'
import type { Bracket, Chart, Line, Mark, Place } from './charts.ts'
import { PeakWindow } from './PeakWindow.tsx'
import { PairWindow } from './PairWindow.tsx'
import { PointWindow } from './PointWindow.tsx'
import { datasetColor, datasetName, placeColor, useReport } from './report.ts'

const WIDTH = 860
const LEFT = 84
const RIGHT = 846
const TOP = 10
/** How near a click must be to a point, and how far a drag must go, in the units of the picture */
const REACH = 16
const SMALLEST_DRAG = 6
/** A click this near to a point of the baseline removes it. */
const KNOT_REACH = 9
/** The numbers of two peaks nearer than this would cover each other, so the second one has only its tick. */
const FLAG_ROOM = 13
/** The size of a point. With many points each one is smaller, so a dense curve does not become a thick band. */
const pointSize = (count: number) => (count > 1500 ? 1.4 : count > 200 ? 2.2 : 3.6)

/** The height of one row of marks above the groups, and the space between them and the highest value */
const BRACKET_ROW = 20
const BRACKET_GAP = 14

interface Scales {
  xAxis: Axis
  yAxis: Axis
  /** Where the Y axis ends. The marks of a test need room above it. */
  top: number
  bottom: number
  /** Of the whole picture */
  height: number
  x: (value: number) => number
  y: (value: number) => number
}

function scalesOf(chart: Chart): Scales {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, chart.free ? Infinity : 0, -Infinity]
  const add = (x: number, y: number) => {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  for (const line of [...chart.lines, ...chart.fits]) for (const [x, y] of line.points) add(x, y)
  for (const mark of chart.marks) add(mark.x, mark.y)
  // Calculated curves can go far away from the points. So they count only where there are no points.
  if (!chart.marks.length) for (const stroke of chart.strokes) for (const [x, y] of stroke.points) add(x, y)
  for (const [x, y] of chart.include) add(x, y)
  if (x0 > x1) [x0, x1, y0, y1] = [0, 1, 0, 1]
  if (!chart.free) y1 = Math.max(y1, 0)
  if (chart.aroundZero) {
    y1 = Math.max(y1, -y0)
    y0 = -y1
  }
  const count = chart.names?.length ?? 0
  const xAxis: Axis = chart.names ? { low: -0.5, high: count - 0.5, step: 1, ticks: chart.names.map((text, at) => ({ at, text })) } : makeAxis(chart.xKind, x0, x1, 8)
  const yAxis = makeAxis('number', y0, y1, chart.height > 300 ? 5 : 4)
  const rows = chart.brackets.reduce((most, { level }) => Math.max(most, level + 1), 0)
  const free = ((chart.height - 48 - TOP) * (yAxis.high - y1)) / (yAxis.high - yAxis.low) // Above the highest value
  const room = rows && Math.max(0, rows * BRACKET_ROW + BRACKET_GAP - free)
  const height = chart.height + room
  const [top, bottom] = [TOP + room, height - 48]
  return {
    xAxis, yAxis, top, bottom, height,
    x: (value) => round2(LEFT + ((RIGHT - LEFT) * (value - xAxis.low)) / (xAxis.high - xAxis.low)),
    y: (value) => round2(bottom - ((bottom - top) * (value - yAxis.low)) / (yAxis.high - yAxis.low)),
  }
}

const linePath = (points: Place[], { x, y }: Scales) => points.map(([px, py], i) => `${i ? 'L' : 'M'}${x(px)} ${y(py)}`).join('')

/** One path for all marks with the same look, so thousands of points stay fast */
function markPaths(marks: Mark[], { x, y }: Scales) {
  const paths = new Map<string, { place: number; state: Mark['state']; d: string[] }>()
  const size = pointSize(marks.length)
  for (const mark of marks) {
    const key = `${mark.place} ${mark.state}`
    if (!paths.has(key)) paths.set(key, { place: mark.place, state: mark.state, d: [] })
    const [px, py] = [x(mark.x), y(mark.y)]
    paths.get(key)!.d.push(symbolPath('circle', px, py, mark.state === 'excluded' ? 4.2 : size) + (mark.state === 'excluded' ? `M${round2(px - 6)} ${round2(py - 6)}l12 12m0-12l-12 12` : ''))
  }
  return [...paths.values()]
}

/** A number above each peak. A number without room is left out, and its tick stays. */
function flagTexts(chart: Chart, { x, y, bottom }: Scales) {
  const texts: { x: number; y: number; number: number }[] = []
  for (const flag of chart.flags) {
    const [px, py] = [x(flag.x), clamp(y(flag.y) + (flag.below ? 26 : -16), TOP + 11, bottom - 4)]
    if (!texts.some((other) => Math.abs(other.x - px) < FLAG_ROOM && Math.abs(other.y - py) < FLAG_ROOM)) texts.push({ x: px, y: py, number: flag.number })
  }
  return texts
}

/** A graph beside the numbers. A click chooses a point or a peak, and dragging across the curve chooses a part of X. With `onPlace`, a click gives its place instead. */
export function ChartView({ chart, onPlace }: { chart: Chart; onPlace?: (x: number, y: number, reach: number) => void }) {
  const { say } = useApp()
  const { place: chosen, pickDataset, point, pickPoint, change, result, hidden, flipHidden } = useReport()
  const clip = useId()
  const scales = useMemo(() => scalesOf(chart), [chart])
  const marks = useMemo(() => markPaths(chart.quiet ? chart.marks.filter((mark) => mark.state === 'excluded') : chart.marks, scales), [chart, scales])
  const flags = useMemo(() => flagTexts(chart, scales), [chart, scales])
  const strokes = useMemo(() => chart.strokes.map((stroke) => ({ ...stroke, d: linePath(stroke.points, scales) })), [chart, scales])
  const canDrag = chart.drag && !onPlace
  const start = useRef<{ x: number; y: number; far: boolean } | null>(null)
  const [band, setBand] = useState<[number, number] | null>(null)
  const { x, y, xAxis, yAxis, top, bottom, height } = scales
  /** The height of a row of marks, above the highest value of all groups */
  const highest = useMemo(() => Math.min(...[...chart.include, ...chart.marks.map((mark): Place => [mark.x, mark.y])].map(([, value]) => scales.y(value))), [chart, scales])
  const bracketY = ({ level }: Bracket) => highest - BRACKET_GAP - level * BRACKET_ROW
  const pickPair = (pair: number) => pickPoint({ chart: chart.id, dataset: '', row: pair, pair: true })

  const pathOf = (line: Line) => linePath(line.points, scales)
  const areaOf = (line: { points: Place[] }) => {
    const ground = y(clamp(0, yAxis.low, yAxis.high))
    return line.points.length ? `${linePath(line.points, scales)}L${x(line.points.at(-1)![0])} ${ground}L${x(line.points[0][0])} ${ground}z` : ''
  }
  const at = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return { x: ((event.clientX - box.left) * WIDTH) / box.width, y: ((event.clientY - box.top) * height) / box.height }
  }
  const valueOf = (across: number) => xAxis.low + ((across - LEFT) / (RIGHT - LEFT)) * (xAxis.high - xAxis.low)
  const choose = (mark: Mark) => {
    pickDataset(mark.place)
    pickPoint({ chart: chart.id, dataset: mark.dataset.key, row: mark.row })
  }

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    start.current = { ...at(event), far: false }
  }
  /** The part between the start of the drag and the mouse, or null for a click */
  const draggedTo = (event: PointerEvent<SVGSVGElement>): [number, number] | null => {
    if (!start.current) return null
    const now = at(event).x
    start.current.far ||= Math.abs(now - start.current.x) > SMALLEST_DRAG
    if (!start.current.far || !canDrag) return null
    const ends = [start.current.x, now].map((value) => clamp(value, LEFT, RIGHT))
    return [Math.min(...ends), Math.max(...ends)]
  }
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const part = draggedTo(event)
    if (!part) return
    setBand(part)
    pickPoint(null)
  }
  const stopDrag = () => {
    start.current = null
    setBand(null)
  }
  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const from = start.current
    const part = draggedTo(event) // Not from the screen: after a fast drag, the last move is not drawn yet.
    stopDrag()
    if (!from) return
    if (part) {
      const kind = chart.xKind
      const [low, high] = part.map((value) => roundToAxis(valueOf(value), xAxis, kind))
      if (low >= high) return
      change({ range: 'x', start: low, end: high })
      const unit = result?.datasets[0]?.units.x
      return say(`This report now uses X from ${limitText(low, kind)} to ${limitText(high, kind)}${unit ? ` ${unit}` : ''}.`)
    }
    if (onPlace) {
      if (from.x < LEFT || from.x > RIGHT) return
      const value = yAxis.low + ((bottom - clamp(from.y, top, bottom)) / (bottom - top)) * (yAxis.high - yAxis.low)
      return onPlace(valueOf(from.x), roundToAxis(value, yAxis, 'number', 200), valueOf(LEFT + KNOT_REACH) - xAxis.low)
    }
    const flag = chart.flags.filter((item) => item.peak).map((item) => ({ peak: item.peak!, away: Math.hypot(x(item.x) - from.x, y(item.y) + (item.below ? 16 : -16) - from.y) })).toSorted((a, b) => a.away - b.away)[0]
    if (flag && flag.away < REACH) return pickPoint({ chart: chart.id, dataset: result!.datasets[chosen].key, row: flag.peak.row, peak: true })
    const bracket = chart.brackets.find((one) => Math.abs(bracketY(one) - 4 - from.y) < BRACKET_ROW / 2 && from.x >= x(Math.min(one.from, one.to)) && from.x <= x(Math.max(one.from, one.to)))
    if (bracket) return pickPair(bracket.pair)
    if (hidden.has('points')) return pickPoint(null)
    let best: Mark | null = null
    let reach = REACH
    for (const mark of chart.marks) {
      const distance = Math.hypot(x(mark.x) - from.x, y(mark.y) - from.y)
      if (distance < reach) [best, reach] = [mark, distance]
    }
    if (best) choose(best)
    else pickPoint(null)
  }

  const pickedPeak = point?.peak && point.chart === chart.id ? chart.flags.find(({ peak }) => peak?.row === point.row) : undefined
  const pickedPair = point?.pair && point.chart === chart.id ? chart.brackets.find(({ pair }) => pair === point.row) : undefined
  const picked = point?.chart === chart.id && !point.peak && !point.pair ? chart.marks.find((mark) => mark.row === point.row && mark.dataset.key === point.dataset) : undefined
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && (picked || pickedPeak || pickedPair)) {
      event.stopPropagation()
      return pickPoint(null)
    }
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    const mine = chart.marks.filter((mark) => mark.place === chosen).toSorted((a, b) => a.row - b.row)
    if (!step || !mine.length) return
    event.preventDefault()
    choose(mine[clamp(picked ? mine.indexOf(picked) + step : 0, 0, mine.length - 1)])
  }

  /** Over the points only in “Every value”, where they are the mean and the SD */
  const lines = [...chart.lines, ...chart.fits].map((line, i) => <path key={i} d={pathOf(line)} fill="none" stroke={placeColor(result, line.place)} strokeWidth={line.width} opacity={line.opacity} strokeLinejoin="round" strokeLinecap="round" />)
  /** How many letters of a name fit under its place */
  const letters = chart.names ? Math.max(3, Math.floor((RIGHT - LEFT) / chart.names.length / 7.4)) : Infinity
  const lastTick = xAxis.ticks.at(-1)
  const strokePaths = (under: boolean) => strokes.map(({ id, d, color, width, opacity, dash, always, under: below }, i) => Boolean(below) === under && (always || !hidden.has(id)) && <path key={i} d={d} fill="none" stroke={color} strokeWidth={width} strokeDasharray={dash} opacity={opacity} strokeLinejoin="round" clipPath={`url(#${clip})`} />)
  return (
    <div className="chart">
      {!chart.names && chart.shown.length > 1 && (
        <div className="chart-keys" role="group" aria-label="Datasets">
          {chart.shown.map((place) => (
            <button key={place} aria-pressed={place === chosen} onClick={() => pickDataset(place)}>
              <span className="chart-key" style={{ background: placeColor(result, place) }} />
              <span className="cut">{datasetName(result!.datasets[place])}</span>
            </button>
          ))}
        </div>
      )}
      {chart.legend.length > 0 && <div className="chart-keys chart-legend">{chart.legend.map((name, i) => <span key={name}><span className="chart-key" style={{ background: datasetColor(i) }} /><span className="cut">{name}</span></span>)}</div>}
      {chart.keys.length > 0 && (
        <div className="chart-keys" role="group" aria-label="Lines in this graph">
          {chart.keys.map(({ id, name, color, look }) => (
            <button key={id} aria-pressed={!hidden.has(id)} title={hidden.has(id) ? `Show “${name}”` : `Hide “${name}”`} onClick={() => flipHidden(id)}>
              {look === 'dot' ? <span className="chart-key" style={{ background: color }} /> : <span className="chart-line-key" style={{ borderTopColor: color, borderTopStyle: look === 'dashed' ? 'dashed' : 'solid' }} />}
              <span className="cut">{name}</span>
            </button>
          ))}
        </div>
      )}
      <div className="chart-paper">
        <svg
          viewBox={`0 0 ${WIDTH} ${height}`}
          role="img"
          tabIndex={chart.marks.length ? 0 : undefined}
          aria-label={`${chart.label}.${chart.marks.length ? ' Left and right arrow keys read the points.' : ''}`}
          className={onPlace ? 'place' : chart.drag ? 'drag' : undefined}
          {...{ onPointerDown, onPointerMove, onPointerUp, onPointerCancel: stopDrag, onKeyDown }}
        >
          <path className="chart-grid" d={yAxis.ticks.map((tick) => `M${LEFT} ${y(tick.at)}H${RIGHT}`).join('')} />
          {chart.areas.map((area) => <path key={area.place} d={areaOf(area)} fill={placeColor(result, area.place)} opacity={area.opacity} />)}
          <clipPath id={clip}><rect x={LEFT} y={TOP} width={RIGHT - LEFT} height={bottom - TOP} /></clipPath>
          {chart.fills.map((fill, i) => !hidden.has(fill.id) && <path key={i} d={areaOf(fill)} fill={fill.color} opacity={fill.opacity} clipPath={`url(#${clip})`} />)}
          {band && <rect className="chart-band" x={band[0]} y={TOP} width={band[1] - band[0]} height={bottom - TOP} />}
          {!chart.names && lines}
          {chart.shapes.map(({ place, points, opacity, width }, i) => <path key={i} d={`${linePath(points, scales)}z`} fill={placeColor(result, place)} fillOpacity={opacity} stroke={width ? placeColor(result, place) : 'none'} strokeWidth={width} strokeLinejoin="round" />)}
          {strokePaths(true)}
          {marks.map(({ place, state, d }) => {
            if (state !== 'excluded' && hidden.has('points')) return null
            const color = state === 'excluded' ? EXCLUDED_COLOR : placeColor(result, place)
            const open = state !== 'used' || chart.names !== null
            return <path key={`${place} ${state}`} d={d.join('')} fill={open ? '#fff' : color} stroke={color} strokeWidth={1.4} opacity={state === 'outside' ? 0.45 : chart.names && state === 'used' ? 0.6 : 1} />
          })}
          {chart.names && lines}
          {strokePaths(false)}
          {strokes.map(({ label, points }) => label && <text key={label} x={x(points.at(-1)![0]) - 6} y={y(points.at(-1)![1]) - 6} textAnchor="end">{label}</text>)}
          {chart.knots.map(([kx, ky], i) => <path key={i} className="chart-knot" d={symbolPath('square', x(kx), y(ky), 5)} clipPath={`url(#${clip})`} />)}
          <path className="chart-flag" d={chart.flags.map((flag) => `M${x(flag.x)} ${round2(y(flag.y) + (flag.below ? 5 : -5))}v${flag.below ? 7 : -7}`).join('')} />
          {flags.map((flag) => <text key={flag.number} className="chart-number" x={flag.x} y={flag.y} textAnchor="middle">{flag.number}</text>)}
          {chart.diamonds.map((top) => <path key={top.place} d={symbolPath('diamond', x(top.x), y(top.y), 6.5)} fill={placeColor(result, top.place)} stroke="#fff" strokeWidth={1} />)}
          {chart.brackets.map((one) => {
            const [left, right, line] = [x(Math.min(one.from, one.to)) + 3, x(Math.max(one.from, one.to)) - 3, round2(bracketY(one))]
            return (
              <g key={one.pair} className={one === pickedPair ? 'chart-mark chosen' : 'chart-mark'}>
                <path d={`M${left} ${line + 6}V${line}H${right}V${line + 6}`} />
                <text x={round2((left + right) / 2)} y={line - (one.text.startsWith('*') ? 1 : 5)} textAnchor="middle">{one.text}</text>
              </g>
            )
          })}
          {picked && <circle className="chart-picked" cx={x(picked.x)} cy={y(picked.y)} r={7.5} />}
          {pickedPeak && <circle className="chart-picked" cx={x(pickedPeak.x)} cy={y(pickedPeak.y)} r={7.5} />}
          <path className="chart-frame" d={`M${LEFT} ${top}V${bottom}H${RIGHT}${yAxis.low < 0 ? `M${LEFT} ${y(0)}H${RIGHT}` : ''}`} />
          {yAxis.ticks.map((tick) => <text key={tick.at} x={LEFT - 8} y={y(tick.at) + 4.5} textAnchor="end">{tick.text}</text>)}
          {xAxis.ticks.map((tick) => (
            <text key={tick.at} x={x(tick.at)} y={bottom + 19} textAnchor={!chart.names && tick === lastTick && x(tick.at) > RIGHT - 20 ? 'end' : 'middle'}>
              {tick.text.length > letters ? `${tick.text.slice(0, letters - 1)}…` : tick.text}
              {tick.text.length > letters && <title>{tick.text}</title>}
            </text>
          ))}
          <text transform={`translate(17 ${(top + bottom) / 2}) rotate(-90)`} textAnchor="middle">{chart.yTitle}</text>
          <text x={(LEFT + RIGHT) / 2} y={height - 10} textAnchor="middle">{chart.xTitle}</text>
        </svg>
        {picked && <PointWindow mark={picked} left={x(picked.x) / WIDTH} top={y(picked.y) / height} />}
        {pickedPair && <PairWindow pair={pickedPair.pair} left={x((pickedPair.from + pickedPair.to) / 2) / WIDTH} top={bracketY(pickedPair) / height} />}
        {pickedPeak && <PeakWindow peak={pickedPeak.peak!} number={pickedPeak.number} left={x(pickedPeak.x) / WIDTH} top={y(pickedPeak.y) / height} />}
      </div>
    </div>
  )
}
