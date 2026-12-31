import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useApp } from '../shared/app.ts'
import { limitText } from '../shared/analysisText.ts'
import { EXCLUDED_COLOR, symbolPath } from '../shared/figure/symbols.ts'
import { clamp, round2 } from '../shared/figure/units.ts'
import { makeAxis, roundToAxis, type Axis } from './axis.ts'
import type { Chart, Line, Mark } from './charts.ts'
import { PointWindow } from './PointWindow.tsx'
import { datasetColor, datasetName, useReport } from './report.ts'

const WIDTH = 860
const LEFT = 84
const RIGHT = 846
const TOP = 10
/** How near a click must be to a point, and how far a drag must go, in the units of the picture */
const REACH = 16
const SMALLEST_DRAG = 6
/** The size of a point. With many points each one is smaller, so a dense curve does not become a thick band. */
const pointSize = (count: number) => (count > 1500 ? 1.4 : count > 200 ? 2.2 : 3.6)

interface Scales {
  xAxis: Axis
  yAxis: Axis
  bottom: number
  x: (value: number) => number
  y: (value: number) => number
}

function scalesOf(chart: Chart): Scales {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, 0, -Infinity]
  const add = (x: number, y: number) => {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  for (const line of [...chart.lines, ...chart.fits]) for (const [x, y] of line.points) add(x, y)
  for (const mark of chart.marks) add(mark.x, mark.y)
  if (x0 > x1) [x0, x1, y1] = [0, 1, 1]
  y1 = Math.max(y1, 0)
  if (chart.aroundZero) {
    y1 = Math.max(y1, -y0)
    y0 = -y1
  }
  const count = chart.names?.length ?? 0
  const xAxis: Axis = chart.names ? { low: -0.5, high: count - 0.5, step: 1, ticks: chart.names.map((text, at) => ({ at, text })) } : makeAxis(chart.xKind, x0, x1, 8)
  const yAxis = makeAxis('number', y0, y1, chart.height > 300 ? 5 : 4)
  const bottom = chart.height - 48
  return {
    xAxis, yAxis, bottom,
    x: (value) => round2(LEFT + ((RIGHT - LEFT) * (value - xAxis.low)) / (xAxis.high - xAxis.low)),
    y: (value) => round2(bottom - ((bottom - TOP) * (value - yAxis.low)) / (yAxis.high - yAxis.low)),
  }
}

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

/** A graph beside the numbers. A click chooses a point, and dragging across the curve chooses a part of X. */
export function ChartView({ chart }: { chart: Chart }) {
  const { say } = useApp()
  const { place: chosen, pickDataset, point, pickPoint, change, result } = useReport()
  const scales = useMemo(() => scalesOf(chart), [chart])
  const marks = useMemo(() => markPaths(chart.marks, scales), [chart, scales])
  const start = useRef<{ x: number; y: number; far: boolean } | null>(null)
  const [band, setBand] = useState<[number, number] | null>(null)
  const { x, y, xAxis, yAxis, bottom } = scales

  const pathOf = (line: Line) => line.points.map(([px, py], i) => `${i ? 'L' : 'M'}${x(px)} ${y(py)}`).join('')
  const areaOf = (line: Line) => {
    const ground = y(clamp(0, yAxis.low, yAxis.high))
    return line.points.length ? `${pathOf(line)}L${x(line.points.at(-1)![0])} ${ground}L${x(line.points[0][0])} ${ground}z` : ''
  }
  const at = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return { x: ((event.clientX - box.left) * WIDTH) / box.width, y: ((event.clientY - box.top) * chart.height) / box.height }
  }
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
    if (!start.current.far || !chart.drag) return null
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
      const [low, high] = part.map((value) => roundToAxis(xAxis.low + ((value - LEFT) / (RIGHT - LEFT)) * (xAxis.high - xAxis.low), xAxis, kind))
      if (low >= high) return
      change({ range: 'x', start: low, end: high })
      const unit = result?.datasets[0]?.units.x
      return say(`This report now uses X from ${limitText(low, kind)} to ${limitText(high, kind)}${unit ? ` ${unit}` : ''}.`)
    }
    let best: Mark | null = null
    let reach = REACH
    for (const mark of chart.marks) {
      const distance = Math.hypot(x(mark.x) - from.x, y(mark.y) - from.y)
      if (distance < reach) [best, reach] = [mark, distance]
    }
    if (best) choose(best)
    else pickPoint(null)
  }

  const picked = point?.chart === chart.id ? chart.marks.find((mark) => mark.row === point.row && mark.dataset.key === point.dataset) : undefined
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && picked) {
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
  const lines = [...chart.lines, ...chart.fits].map((line, i) => <path key={i} d={pathOf(line)} fill="none" stroke={datasetColor(line.place)} strokeWidth={line.width} opacity={line.opacity} strokeLinejoin="round" strokeLinecap="round" />)
  /** How many letters of a name fit under its place */
  const letters = chart.names ? Math.max(3, Math.floor((RIGHT - LEFT) / chart.names.length / 7.4)) : Infinity
  const lastTick = xAxis.ticks.at(-1)
  return (
    <div className="chart">
      {!chart.names && chart.shown.length > 1 && (
        <div className="chart-keys" role="group" aria-label="Datasets">
          {chart.shown.map((place) => (
            <button key={place} aria-pressed={place === chosen} onClick={() => pickDataset(place)}>
              <span className="chart-key" style={{ background: datasetColor(place) }} />
              <span className="cut">{datasetName(result!.datasets[place])}</span>
            </button>
          ))}
        </div>
      )}
      <div className="chart-paper">
        <svg
          viewBox={`0 0 ${WIDTH} ${chart.height}`}
          role="img"
          tabIndex={chart.marks.length ? 0 : undefined}
          aria-label={`${chart.label}.${chart.marks.length ? ' Left and right arrow keys read the points.' : ''}`}
          className={chart.drag ? 'drag' : undefined}
          {...{ onPointerDown, onPointerMove, onPointerUp, onPointerCancel: stopDrag, onKeyDown }}
        >
          <path className="chart-grid" d={yAxis.ticks.map((tick) => `M${LEFT} ${y(tick.at)}H${RIGHT}`).join('')} />
          {chart.areas.map((area) => <path key={area.place} d={areaOf(area)} fill={datasetColor(area.place)} opacity={area.opacity} />)}
          {band && <rect className="chart-band" x={band[0]} y={TOP} width={band[1] - band[0]} height={bottom - TOP} />}
          {!chart.names && lines}
          {marks.map(({ place, state, d }) => {
            const color = state === 'excluded' ? EXCLUDED_COLOR : datasetColor(place)
            const open = state !== 'used' || chart.names !== null
            return <path key={`${place} ${state}`} d={d.join('')} fill={open ? '#fff' : color} stroke={color} strokeWidth={1.4} opacity={state === 'outside' ? 0.45 : chart.names && state === 'used' ? 0.6 : 1} />
          })}
          {chart.names && lines}
          {chart.diamonds.map((top) => <path key={top.place} d={symbolPath('diamond', x(top.x), y(top.y), 6.5)} fill={datasetColor(top.place)} stroke="#fff" strokeWidth={1} />)}
          {picked && <circle className="chart-picked" cx={x(picked.x)} cy={y(picked.y)} r={7.5} />}
          <path className="chart-frame" d={`M${LEFT} ${TOP}V${bottom}H${RIGHT}${yAxis.low < 0 ? `M${LEFT} ${y(0)}H${RIGHT}` : ''}`} />
          {yAxis.ticks.map((tick) => <text key={tick.at} x={LEFT - 8} y={y(tick.at) + 4.5} textAnchor="end">{tick.text}</text>)}
          {xAxis.ticks.map((tick) => (
            <text key={tick.at} x={x(tick.at)} y={bottom + 19} textAnchor={!chart.names && tick === lastTick && x(tick.at) > RIGHT - 20 ? 'end' : 'middle'}>
              {tick.text.length > letters ? `${tick.text.slice(0, letters - 1)}…` : tick.text}
              {tick.text.length > letters && <title>{tick.text}</title>}
            </text>
          ))}
          <text transform={`translate(17 ${(TOP + bottom) / 2}) rotate(-90)`} textAnchor="middle">{chart.yTitle}</text>
          <text x={(LEFT + RIGHT) / 2} y={chart.height - 10} textAnchor="middle">{chart.xTitle}</text>
        </svg>
        {picked && <PointWindow mark={picked} left={x(picked.x) / WIDTH} top={y(picked.y) / chart.height} />}
      </div>
    </div>
  )
}
