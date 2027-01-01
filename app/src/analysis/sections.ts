import { compareSections } from './compareSections.ts'
import type { AnalysisKind, AnalysisResult, AnalysisSettings, PeaksDataset } from '../shared/engine.ts'
import { datasetName, type ClickMode } from './report.ts'

/** One part of a report. `id` is also the name of its table and its graph. */
export interface Section {
  id: string
  title: string
  note?: string
  /** Shows the sentence for a paper */
  words?: boolean
}

const DRAG = 'Drag across the curve to'
const BASELINE_NOTE = 'Click to add a point of the baseline. Click a point again to remove it. The baseline joins the points with straight lines.'

const SECTIONS: Record<Exclude<AnalysisKind, 'curve' | 'peaks' | 'smooth' | 'compare'>, readonly Section[]> = {
  statistics: [
    { id: 'numbers', title: 'Statistics', words: true },
    { id: 'quartiles', title: 'Quartiles', note: 'A quartile between two values is read from the straight line between them, at place (n − 1) · p.' },
    { id: 'picture', title: 'Every value', note: 'The thick line is the mean. The thin line is one SD up and down. Click a point to see its row.' },
  ],
  line: [
    { id: 'numbers', title: 'Parameters', words: true },
    { id: 'quality', title: 'Quality of the fit' },
    { id: 'picture', title: 'Fitted lines', note: `${DRAG} fit another part. Click a point to exclude it.` },
    { id: 'residuals', title: 'Residuals', note: 'If a straight line suits the data, the points lie on both sides of zero without a pattern. A curve here means that a line is too simple for this range.' },
  ],
  area: [
    { id: 'numbers', title: 'Area', words: true },
    { id: 'picture', title: 'Area under the curve', note: `${DRAG} measure another part. The area is counted from zero, not from a baseline.` },
    { id: 'total', title: 'Total after each point' },
    { id: 'steps', title: 'Between the points' },
  ],
  highest: [
    { id: 'numbers', title: 'Highest values', words: true },
    { id: 'picture', title: 'Where they are', note: `${DRAG} search another part. A diamond marks the highest measured point. This is not a fitted peak.` },
    { id: 'beside', title: 'Points beside it', note: 'If the highest point is the first or last one, the real highest value may lie outside your measurement.' },
  ],
}

const ALL: Section = { id: 'all', title: 'All datasets', note: 'Click a row to see its details below.' }

/** The parts of a report, from top to bottom. A calculated curve needs other parts for one dataset than for several, and fitted peaks more than measured ones. */
export function sectionsOf(settings: AnalysisSettings, result: AnalysisResult | null, place: number, mode: ClickMode): readonly Section[] {
  const { kind, signal } = settings
  if (kind === 'compare') return compareSections(settings, result?.kind === 'compare' ? result : null)
  if (kind !== 'curve' && kind !== 'peaks' && kind !== 'smooth') return SECTIONS[kind]
  const dataset = result?.datasets[place]
  const several = (result?.datasets.length ?? 0) > 1
  const of = several && dataset ? ` of ${datasetName(dataset)}` : ''
  const all = several ? [ALL] : []
  if (kind === 'curve') {
    return [
      ...all,
      { id: 'parameters', title: `Parameters${of}`, words: true },
      { id: 'quality', title: 'Quality of the fit' },
      { id: 'picture', title: several ? 'Fitted curves' : 'Fitted curve', note: dataset?.problem ? 'The dashed line shows the curve from the starting values. If it is far from the points, change them in the settings.' : `${DRAG} fit another part. Click a point to exclude it.` },
      { id: 'residuals', title: 'Residuals', note: 'If the function suits the data, the points lie on both sides of zero without a pattern.' },
    ]
  }
  if (kind === 'smooth') {
    const changed = signal.smoothing !== 'none' || signal.baseline !== 'none'
    return [
      ...all,
      { id: 'picture', title: `Raw and new curve${of}`, note: mode === 'baseline' ? BASELINE_NOTE : 'The measured curve stays in the sheet. It never changes.' },
      { id: 'new', title: 'New curve', note: changed ? 'Use this curve in a graph, or make a sheet with the measured and the new curve: “Use results” above.' : 'Choose a smoothing method or a baseline in the settings.' },
      { id: 'changes', title: 'What changed', words: true },
    ]
  }
  const isFitted = Boolean((dataset as PeaksDataset | undefined)?.more?.fit)
  return [
    ...all,
    { id: 'picture', title: `Curve and peaks${of}`, note: { look: `Click a number to see the peak or to remove it. ${DRAG} use only a part.`, peak: 'Click on the curve where a peak is missing, for example on a shoulder.', baseline: BASELINE_NOTE }[mode] },
    { id: 'peaks', title: isFitted ? 'Fitted peaks' : 'Peaks', words: true },
    ...(isFitted ? [
      { id: 'flat', title: 'Fitted peaks and their sum', note: 'All peaks are fitted together to the measured values, not to the smooth curve. The errors do not include the choice of the baseline.' },
      { id: 'residuals', title: 'Residuals', note: 'A wave here means that a peak is missing or that the other shape suits the data better.' },
    ] : [
      { id: 'flat', title: signal.baseline === 'none' ? 'Areas of the peaks' : 'After the baseline', note: 'The colored parts are the areas in the table. Where two peaks overlap, they are cut at the valley. To separate them, choose a shape in the settings.' },
    ]),
  ]
}
