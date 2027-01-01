import { withUnit } from '../shared/analysisText.ts'
import type { AnalysisResult, AnalysisSettings, Dataset, DrawnPoints, FoundPeak, Kind, Points } from '../shared/engine.ts'
import { compareCharts, type GroupLook } from './compareCharts.ts'
import { curveCharts } from './curveCharts.ts'
import { datasetName } from './report.ts'
import { signalCharts } from './signalCharts.ts'
import { commonUnits } from './tables.ts'

export type Place = [x: number, y: number]

export interface Mark {
  dataset: Dataset
  /** The place of the dataset in the report, which decides its color */
  place: number
  x: number
  y: number
  row: number
  state: 'used' | 'outside' | 'excluded'
}

export interface Line {
  place: number
  points: Place[]
  width: number
  opacity: number
}

/** A calculated curve with its own color. The user can hide it with the key that has the same ID. */
export interface Stroke {
  id: string
  points: Place[]
  color: string
  width: number
  opacity?: number
  dash?: string
  /** Also visible while its key is off */
  always?: boolean
  /** Below the points instead of above them */
  under?: boolean
  /** Written above its right end */
  label?: string
}

/** A closed shape of one group, such as a box */
export interface Shape {
  place: number
  points: Place[]
  /** Of its color inside */
  opacity: number
  /** Of the line around it */
  width: number
}

/** The mark of a test above two groups */
export interface Bracket {
  from: number
  to: number
  /** Its row, from 0 at the bottom */
  level: number
  text: string
  /** The place of its pair in the report, for a click */
  pair: number
}

/** The number above a peak, or below a peak that points down */
export interface Flag {
  x: number
  y: number
  number: number
  below: boolean
  /** The peak that a click opens */
  peak: FoundPeak | null
}

/** One line of the legend. A click hides or shows what it names. */
export interface ChartKey {
  id: string
  name: string
  color: string
  look: 'line' | 'dashed' | 'dot'
}

/** One graph of a report, in the units of the data */
export interface Chart {
  id: string
  label: string
  height: number
  /** Dragging across it chooses a part of X. */
  drag: boolean
  /** For a graph with one place for each dataset instead of an X axis */
  names: string[] | null
  /** The datasets it can show, by their place in the report */
  shown: number[]
  xKind: Kind
  xTitle: string
  yTitle: string
  /** Zero lies in the middle of the Y axis. */
  aroundZero: boolean
  lines: Line[]
  areas: Line[]
  marks: Mark[]
  /** Fitted lines */
  fits: Line[]
  /** Highest points */
  diamonds: { place: number; x: number; y: number }[]
  keys: ChartKey[]
  strokes: Stroke[]
  /** Colored parts between a curve and zero. `id` is that of its key. */
  fills: { id: string; points: Place[]; color: string; opacity: number }[]
  flags: Flag[]
  /** Chosen points of a baseline */
  knots: Place[]
  /** The Y axis does not have to begin at zero. */
  free: boolean
  /** Only excluded points are drawn, but every point can be clicked. */
  quiet: boolean
  /** More places that the axes must show */
  include: Place[]
  shapes: Shape[]
  brackets: Bracket[]
  /** The names of the colors, if several groups share one place on the axis */
  legend: string[]
  /** Shown below the graph */
  note: string
}

/** What the graphs of every kind of report begin with */
export interface ChartParts {
  base: Omit<Chart, 'id' | 'label'>
  shown: number[]
  units: Dataset['units']
  marksOf: (place: number, points: Points, state: Mark['state']) => Mark[]
  allMarks: (place: number) => Mark[]
}

/** More curves than this cannot be told apart in a small graph. */
const MOST_SHOWN = 12

/** The first datasets, and always the chosen one */
export function shownPlaces(count: number, chosen: number): number[] {
  const first = Array.from({ length: Math.min(count, MOST_SHOWN) }, (_, place) => place)
  return first.includes(chosen) || chosen >= count ? first : [...first.slice(0, -1), chosen]
}

export const placesOf = ({ x, y }: DrawnPoints): Place[] => x.map((at, i) => [at, y[i]])

/** All points in the order of their rows */
export const joined = (...parts: Points[]): Place[] =>
  parts
    .flatMap((part) => part.row.map((row, i) => ({ row, at: [part.x[i], part.y[i]] as Place })))
    .toSorted((a, b) => a.row - b.row)
    .map((point) => point.at)

/** All graphs of a report, by the name of their section. `whole` also shows the points outside the range. */
export function reportCharts(result: AnalysisResult, chosen: number, whole: boolean, groupName: string, settings: AnalysisSettings, look: GroupLook = 'box'): Record<string, Chart> {
  const shown = shownPlaces(result.datasets.length, chosen)
  const first = result.datasets[0]
  const units = commonUnits(result)
  const oneName = result.datasets.every((dataset) => dataset.y_name === first.y_name)
  const yTitle = withUnit(oneName ? first.y_name : 'Y', units.y)
  const xTitle = withUnit(first.x_name || 'X', units.x)
  const base: ChartParts['base'] = {
    height: 318, drag: false, names: null, shown, xKind: first.x_kind, xTitle, yTitle, aroundZero: false, lines: [], areas: [], marks: [], fits: [], diamonds: [],
    keys: [], strokes: [], fills: [], flags: [], knots: [], free: false, quiet: false, include: [], shapes: [], brackets: [], legend: [], note: '',
  }

  const marksOf = (place: number, points: Points, state: Mark['state']): Mark[] => points.row.map((row, i) => ({ dataset: result.datasets[place], place, x: points.x[i], y: points.y[i], row, state }))
  const allMarks = (place: number): Mark[] => {
    const { points, outside, excluded } = result.datasets[place]
    return [...(whole ? marksOf(place, outside, 'outside') : []), ...marksOf(place, points, 'used'), ...excluded.map((point): Mark => ({ dataset: result.datasets[place], place, x: point.x, y: point.y, row: point.row, state: 'excluded' }))]
  }
  const curve = (place: number): Line => {
    const { points, outside } = result.datasets[place]
    return { place, points: whole ? joined(points, outside) : joined(points), width: place === chosen ? 1.8 : 1.4, opacity: 0.4 }
  }

  switch (result.kind) {
    case 'statistics': {
      const lines: Line[] = []
      const marks: Mark[] = []
      shown.forEach((place, at) => {
        const { numbers } = result.datasets[place]
        const across = (half: number, y: number, width: number): Line => ({ place, points: [[at - half, y], [at + half, y]], width, opacity: 1 })
        if (numbers) {
          const { mean, sd } = numbers
          lines.push(across(0.27, mean, 3))
          if (sd) lines.push({ place, points: [[at, mean - sd], [at, mean + sd]], width: 2, opacity: 1 }, across(0.1, mean - sd, 2), across(0.1, mean + sd, 2))
        }
        const values = allMarks(place).filter((mark) => mark.state !== 'outside').toSorted((a, b) => a.row - b.row)
        values.forEach((mark, i) => marks.push({ ...mark, x: at + (values.length > 1 ? 0.36 * (i / (values.length - 1) - 0.5) : 0) }))
      })
      return { picture: { ...base, id: 'picture', label: 'Every value, with the mean and SD of each dataset', names: shown.map((place) => datasetName(result.datasets[place])), xKind: 'number', xTitle: groupName, lines, marks } }
    }
    case 'line': {
      const fitted = shown.flatMap((place): Line[] => {
        const { numbers } = result.datasets[place]
        if (!numbers) return []
        const { slope, intercept, x_low, x_high } = numbers
        return [{ place, points: [x_low, x_high].map((x) => [x, intercept + slope * x]), width: 2.4, opacity: 1 }]
      })
      const residuals = shown.flatMap((place) => (result.datasets[place].more ? [{ place, points: result.datasets[place].more!.residuals }] : []))
      return {
        picture: { ...base, id: 'picture', label: 'Measured points and fitted lines', drag: true, marks: shown.flatMap(allMarks), fits: fitted },
        residuals: {
          ...base, id: 'residuals', label: 'Distance of each point from its line', height: 238, aroundZero: true, yTitle: withUnit('Residual', units.y),
          lines: residuals.map(({ place, points }) => ({ place, points: joined(points), width: 1, opacity: 0.4 })),
          marks: residuals.flatMap(({ place, points }) => marksOf(place, points, 'used')),
        },
      }
    }
    case 'area': {
      const measured = result.datasets[chosen]
      return {
        picture: {
          ...base, id: 'picture', label: 'Curves with the measured area', drag: true, lines: shown.map(curve), marks: allMarks(chosen),
          areas: measured?.numbers ? [{ place: chosen, points: joined(measured.points), width: 0, opacity: 0.18 }] : [],
        },
        total: {
          ...base, id: 'total', label: 'Total area after each point', height: 238, yTitle: withUnit('Area', units.area),
          lines: shown.flatMap((place) => {
            const { more } = result.datasets[place]
            return more ? [{ place, points: joined(more.total), width: place === chosen ? 2.4 : 1.4, opacity: 1 }] : []
          }),
        },
      }
    }
    case 'highest':
      return {
        picture: {
          ...base, id: 'picture', label: 'Curves with their highest points', drag: true, lines: shown.map(curve), marks: shown.flatMap(allMarks),
          diamonds: shown.flatMap((place) => {
            const { numbers } = result.datasets[place]
            return numbers ? [{ place, x: numbers.x, y: numbers.y }] : []
          }),
        },
      }
    case 'compare':
      return compareCharts(result, settings, groupName, look, { base, shown, units, marksOf, allMarks })
    case 'curve':
      return curveCharts(result.datasets, chosen, { base, shown, units, marksOf, allMarks })
    case 'peaks':
    case 'smooth':
      return signalCharts(result.datasets[chosen], chosen, settings, { base: { ...base, shown: [chosen] }, shown, units, marksOf, allMarks })
  }
}
