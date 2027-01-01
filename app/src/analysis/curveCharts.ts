import { withUnit } from '../shared/analysisText.ts'
import type { CurveDataset, DrawnPoints } from '../shared/engine.ts'
import { joined, placesOf, type Chart, type ChartParts, type Mark, type Place, type Stroke } from './charts.ts'
import { datasetColor } from './report.ts'

const FIT = '#f0523a'
const START = '#7551cb'
/** How far a curve may go above or below the points before the graph cuts it, as a part of their height */
const MARGIN = 0.12

/** The lowest and the highest point, not from `Math.min(...values)`, because a long curve has too many values for that */
const spanOf = (marks: Mark[]): [number, number] => marks.reduce<[number, number]>(([low, high], { y }) => [Math.min(low, y), Math.max(high, y)], [Infinity, -Infinity])

/** The graphs of a curve fit: points with their curve, and what is left. */
export function curveCharts(datasets: CurveDataset[], chosen: number, { base, shown, units, marksOf, allMarks }: ChartParts): Record<string, Chart> {
  const several = datasets.length > 1
  const marks = shown.flatMap(allMarks)
  const [low, high] = spanOf(marks)
  const margin = (high - low) * MARGIN
  const near = (points: DrawnPoints): Place[] => placesOf(points).map(([x, y]) => [x, Math.min(high + margin, Math.max(low - margin, y))])
  const curves = shown.flatMap((place): Stroke[] => {
    const curve = datasets[place].more?.curve
    return curve ? [{ id: 'curve', points: placesOf(curve), color: several ? datasetColor(place) : FIT, width: 2.2 }] : []
  })
  const start = datasets[chosen].more?.start
  const residuals = shown.flatMap((place) => {
    const rest = datasets[place].more?.residuals
    return rest ? [{ place, points: rest }] : []
  })
  const name = datasets[chosen].name
  return {
    picture: {
      ...base, id: 'picture', label: 'Measured points and the fitted curve', drag: true, marks, free: low > high / 2,
      strokes: [...(start ? [{ id: 'start', points: placesOf(start), color: START, width: 1.6, dash: '6 5', always: !datasets[chosen].numbers }] : []), ...curves],
      include: shown.flatMap((place) => (datasets[place].more?.curve ? near(datasets[place].more.curve) : [])),
      keys: several ? [{ id: 'start', name: `Starting values of ${name}`, color: START, look: 'dashed' }] : [
        { id: 'points', name: 'Measured', color: datasetColor(chosen), look: 'dot' }, { id: 'curve', name: 'Fitted curve', color: FIT, look: 'line' }, { id: 'start', name: 'Starting values', color: START, look: 'dashed' },
      ],
    },
    residuals: {
      ...base, id: 'residuals', label: 'Distance of each point from its curve', height: 238, aroundZero: true, yTitle: withUnit('Residual', units.y),
      lines: residuals.filter(({ points }) => points.row.length <= 200).map(({ place, points }) => ({ place, points: joined(points), width: 1, opacity: 0.4 })),
      marks: residuals.flatMap(({ place, points }) => marksOf(place, points, 'used')),
    },
  }
}
