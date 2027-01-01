import { withUnit } from '../shared/analysisText.ts'
import type { AnalysisSettings, DrawnPoints, PeaksDataset, PeaksDetails, SignalDetails, SmoothDataset } from '../shared/engine.ts'
import { joined, placesOf, type Chart, type ChartKey, type ChartParts, type Flag, type Place } from './charts.ts'

const MEASURED = '#6b7280'
const NEW = '#087aff'
const BASELINE = '#c77700'
const SUM = '#f0523a'
/** Room for the numbers above the peaks, as a part of the height */
const HEADROOM = 1.08

const isPeaks = (more: SignalDetails): more is PeaksDetails => 'peaks' in more

/** The graphs of the peaks or of the new curve of one dataset */
export function signalCharts(dataset: PeaksDataset | SmoothDataset, chosen: number, { kind, signal }: AnalysisSettings, { base, units, allMarks }: ChartParts): Record<string, Chart> {
  const { more, key } = dataset
  const down = kind === 'peaks' && signal.direction === 'down'
  const peaks = more && isPeaks(more) ? more.peaks : []
  const keys: ChartKey[] = [{ id: 'raw', name: 'Measured', color: MEASURED, look: 'line' }]
  if (more?.smooth) keys.push({ id: 'smooth', name: 'Smooth', color: NEW, look: 'line' })
  if (more?.baseline) keys.push({ id: 'base', name: 'Baseline', color: BASELINE, look: 'dashed' })
  const baseline = more?.baseline ? placesOf(more.baseline) : []
  const picture: Chart = {
    ...base, id: 'picture', label: ['The measured curve', more?.smooth && 'the smooth curve', more?.baseline && 'the baseline'].filter(Boolean).join(', '), drag: true, free: true, quiet: true,
    marks: allMarks(chosen).filter((mark) => mark.state !== 'outside'), keys,
    strokes: [
      { id: 'raw', points: joined(dataset.points), color: MEASURED, width: 1.3, opacity: more?.smooth ? 0.55 : 1 },
      ...(more?.smooth ? [{ id: 'smooth', points: placesOf(more.smooth), color: NEW, width: 1.8 }] : []),
      ...(more?.baseline ? [{ id: 'base', points: baseline, color: BASELINE, width: 2, dash: '7 5' }] : []),
    ],
    include: baseline,
    flags: peaks.map((peak, i): Flag => ({ x: peak.at, y: peak.top, number: i + 1, below: down, peak })),
    knots: signal.baseline === 'points' ? signal.knots.filter((knot) => knot.curve === key).map(({ x, y }): Place => [x, y]) : [],
  }
  if (!more) return { picture }
  const yTitle = signal.baseline === 'none' ? base.yTitle : withUnit(`${down ? 'Depth below' : 'Height above'} the baseline`, units.y)
  const fromZero = (points: DrawnPoints) => ({ free: false, include: [[points.x[0], points.y.reduce((a, b) => Math.max(a, b), 0) * HEADROOM]] as Place[] })
  if (!isPeaks(more)) {
    const changed = more.smooth || more.baseline
    const strokes = changed ? [{ id: 'new', points: placesOf(more.new), color: NEW, width: 1.6 }] : []
    return { picture, new: { ...base, id: 'new', label: 'The new curve', height: 270, yTitle, strokes, ...(more.baseline ? fromZero(more.new) : { free: true }) } }
  }
  const { fit } = more
  if (!fit) {
    const fills = peaks.map((peak, i) => ({ id: 'area', points: placesOf(more.new).filter(([x]) => x >= peak.from_x && x <= peak.to_x), color: NEW, opacity: i % 2 ? 0.34 : 0.17 }))
    return {
      picture,
      flat: {
        ...base, id: 'flat', label: 'The curve without its baseline, with the area of each peak', yTitle, strokes: [{ id: 'new', points: placesOf(more.new), color: NEW, width: 1.5 }], fills, ...fromZero(more.new),
        flags: peaks.map((peak, i): Flag => ({ x: peak.x, y: peak.height, number: i + 1, below: false, peak: null })),
      },
    }
  }
  const each = fit.each.map(placesOf)
  const topOf = (points: Place[]) => points.reduce((a, b) => (b[1] > a[1] ? b : a))
  return {
    picture,
    flat: {
      ...base, id: 'flat', label: 'The curve without its baseline, each fitted peak and their sum', yTitle, ...fromZero(fit.measured),
      keys: [{ id: 'flat', name: 'Measured', color: MEASURED, look: 'line' }, { id: 'each', name: 'Each peak', color: NEW, look: 'line' }, { id: 'sum', name: 'Sum of the peaks', color: SUM, look: 'line' }],
      strokes: [
        { id: 'flat', points: placesOf(fit.measured), color: MEASURED, width: 1.3, opacity: 0.6 },
        ...each.map((points) => ({ id: 'each', points, color: NEW, width: 1.3 })),
        { id: 'sum', points: placesOf(fit.sum), color: SUM, width: 1.8 },
      ],
      fills: each.map((points) => ({ id: 'each', points, color: NEW, opacity: 0.13 })),
      flags: each.map((points, i): Flag => ({ x: peaks[i].x, y: topOf(points)[1], number: i + 1, below: false, peak: null })),
    },
    residuals: { ...base, id: 'residuals', label: 'Measured values minus the sum of the peaks', height: 220, aroundZero: true, yTitle: withUnit('Residual', units.y), strokes: [{ id: 'rest', points: joined(fit.residuals), color: NEW, width: 1.1 }] },
  }
}
